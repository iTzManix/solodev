param(
  [ValidateSet('preview', 'production')]
  [string]$EnvironmentName = 'preview',
  [string]$Region = 'us-east-2',
  [switch]$ReuseSecrets,
  [string]$JobsApiSecret = '',
  [string]$VapidPublicKey = '',
  [string]$VapidPrivateKey = '',
  [string]$VapidSubject = 'mailto:edwinch560@gmail.com',
  [Parameter(Mandatory = $true)]
  [string]$AmplifyBackendUrl,
  [Parameter(Mandatory = $true)]
  [string]$AmplifyBranchArn,
  [string]$AlertEmail = 'edwinch560@gmail.com'
)

$ErrorActionPreference = 'Stop'
$ServiceDir = Split-Path -Parent $PSScriptRoot
Push-Location $ServiceDir

try {
  if (-not $ReuseSecrets) {
    if (-not $JobsApiSecret -or -not $VapidPublicKey -or -not $VapidPrivateKey) {
      throw 'Debes pasar -JobsApiSecret, -VapidPublicKey y -VapidPrivateKey (o usar -ReuseSecrets en un stack existente).'
    }
  }

  $BinDir = Join-Path $ServiceDir 'bin'
  if (-not (Test-Path $BinDir)) {
    New-Item -ItemType Directory -Path $BinDir | Out-Null
  }

  Write-Host '1/4 Compilando binarios Go (linux/arm64)...' -ForegroundColor Cyan
  $env:GOOS = 'linux'
  $env:GOARCH = 'arm64'
  $env:CGO_ENABLED = '0'

  $ApiDir = Join-Path $BinDir 'jobs-api'
  $DispDir = Join-Path $BinDir 'reminder-dispatcher'
  $DigestDir = Join-Path $BinDir 'daily-digest'
  $BackupDir = Join-Path $BinDir 'weekly-backup'
  New-Item -ItemType Directory -Force -Path $ApiDir, $DispDir, $DigestDir, $BackupDir | Out-Null

  go build -tags lambda.norpc -ldflags='-s -w' -o (Join-Path $ApiDir 'bootstrap') ./cmd/jobs-api
  if ($LASTEXITCODE -ne 0) { throw 'Falló build de jobs-api' }

  go build -tags lambda.norpc -ldflags='-s -w' -o (Join-Path $DispDir 'bootstrap') ./cmd/reminder-dispatcher
  if ($LASTEXITCODE -ne 0) { throw 'Falló build de reminder-dispatcher' }

  go build -tags lambda.norpc -ldflags='-s -w' -o (Join-Path $DigestDir 'bootstrap') ./cmd/daily-digest
  if ($LASTEXITCODE -ne 0) { throw 'Falló build de daily-digest' }

  go build -tags lambda.norpc -ldflags='-s -w' -o (Join-Path $BackupDir 'bootstrap') ./cmd/weekly-backup
  if ($LASTEXITCODE -ne 0) { throw 'Falló build de weekly-backup' }

  Remove-Item Env:GOOS, Env:GOARCH, Env:CGO_ENABLED -ErrorAction SilentlyContinue

  Compress-Archive -Path (Join-Path $ApiDir 'bootstrap') -DestinationPath (Join-Path $BinDir 'jobs-api.zip') -Force
  Compress-Archive -Path (Join-Path $DispDir 'bootstrap') -DestinationPath (Join-Path $BinDir 'reminder-dispatcher.zip') -Force
  Compress-Archive -Path (Join-Path $DigestDir 'bootstrap') -DestinationPath (Join-Path $BinDir 'daily-digest.zip') -Force
  Compress-Archive -Path (Join-Path $BackupDir 'bootstrap') -DestinationPath (Join-Path $BinDir 'weekly-backup.zip') -Force

  Write-Host '2/4 Verificando bucket de artefactos...' -ForegroundColor Cyan
  $AccountId = (aws sts get-caller-identity --query Account --output text).Trim()
  if (-not $AccountId) { throw 'No se pudo obtener el ID del proyecto AWS.' }
  $ArtifactBucket = "solodev-jobs-deploy-$AccountId-$Region"

  $PrevErrorAction = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  aws s3api head-bucket --bucket $ArtifactBucket --region $Region 2>$null | Out-Null
  $HeadExitCode = $LASTEXITCODE
  $ErrorActionPreference = $PrevErrorAction

  if ($HeadExitCode -ne 0) {
    aws s3api create-bucket `
      --bucket $ArtifactBucket `
      --region $Region `
      --create-bucket-configuration "LocationConstraint=$Region" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "No se pudo crear el bucket $ArtifactBucket" }
    aws s3api put-public-access-block `
      --bucket $ArtifactBucket `
      --public-access-block-configuration 'BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "No se pudo bloquear acceso público en $ArtifactBucket" }
  }

  Write-Host '3/4 Empaquetando plantilla CloudFormation...' -ForegroundColor Cyan
  $PackagedTemplate = Join-Path $BinDir 'packaged.yaml'
  aws cloudformation package `
    --template-file template.yaml `
    --s3-bucket $ArtifactBucket `
    --region $Region `
    --output-template-file $PackagedTemplate
  if ($LASTEXITCODE -ne 0) { throw 'Falló cloudformation package' }

  $StackName = "solodev-jobs-$EnvironmentName"
  Write-Host "4/4 Desplegando stack $StackName..." -ForegroundColor Cyan

  if ($ReuseSecrets) {
    $Params = @(
      "ParameterKey=EnvironmentName,UsePreviousValue=true",
      "ParameterKey=JobsApiSecret,UsePreviousValue=true",
      "ParameterKey=VapidPublicKey,UsePreviousValue=true",
      "ParameterKey=VapidPrivateKey,UsePreviousValue=true",
      "ParameterKey=VapidSubject,UsePreviousValue=true",
      "ParameterKey=Timezone,UsePreviousValue=true",
      "ParameterKey=AmplifyBackendUrl,ParameterValue=$AmplifyBackendUrl",
      "ParameterKey=AmplifyBranchArn,ParameterValue=$AmplifyBranchArn",
      "ParameterKey=AlertEmail,ParameterValue=$AlertEmail"
    )
    aws cloudformation update-stack `
      --stack-name $StackName `
      --template-body "file://$PackagedTemplate" `
      --region $Region `
      --capabilities CAPABILITY_IAM `
      --parameters $Params
    if ($LASTEXITCODE -ne 0) { throw 'Falló cloudformation update-stack' }

    Write-Host 'Esperando a que finalice la actualización del stack...' -ForegroundColor Cyan
    aws cloudformation wait stack-update-complete --stack-name $StackName --region $Region
    if ($LASTEXITCODE -ne 0) { throw 'El stack no llegó a UPDATE_COMPLETE' }
  } else {
    aws cloudformation deploy `
      --template-file $PackagedTemplate `
      --stack-name $StackName `
      --region $Region `
      --capabilities CAPABILITY_IAM `
      --parameter-overrides `
        "EnvironmentName=$EnvironmentName" `
        "JobsApiSecret=$JobsApiSecret" `
        "VapidPublicKey=$VapidPublicKey" `
        "VapidPrivateKey=$VapidPrivateKey" `
        "VapidSubject=$VapidSubject" `
        'Timezone=America/La_Paz' `
        "AmplifyBackendUrl=$AmplifyBackendUrl" `
        "AmplifyBranchArn=$AmplifyBranchArn" `
        "AlertEmail=$AlertEmail"
    if ($LASTEXITCODE -ne 0) { throw 'Falló cloudformation deploy' }
  }

  $ApiUrl = (aws cloudformation describe-stacks `
    --stack-name $StackName `
    --region $Region `
    --query "Stacks[0].Outputs[?OutputKey=='JobsApiUrl'].OutputValue" `
    --output text).Trim()
  $DigestFn = (aws cloudformation describe-stacks `
    --stack-name $StackName `
    --region $Region `
    --query "Stacks[0].Outputs[?OutputKey=='DailyDigestFunctionName'].OutputValue" `
    --output text).Trim()
  $BackupBucket = (aws cloudformation describe-stacks `
    --stack-name $StackName `
    --region $Region `
    --query "Stacks[0].Outputs[?OutputKey=='WeeklyBackupBucketName'].OutputValue" `
    --output text).Trim()
  $BackupFn = (aws cloudformation describe-stacks `
    --stack-name $StackName `
    --region $Region `
    --query "Stacks[0].Outputs[?OutputKey=='WeeklyBackupFunctionName'].OutputValue" `
    --output text).Trim()

  Write-Host "`nDespliegue completado." -ForegroundColor Green
  Write-Host "JOBS_API_URL=$ApiUrl"
  Write-Host "DAILY_DIGEST_FUNCTION=$DigestFn"
  Write-Host "WEEKLY_BACKUP_BUCKET=$BackupBucket"
  Write-Host "WEEKLY_BACKUP_FUNCTION=$BackupFn"
} finally {
  Pop-Location
}
