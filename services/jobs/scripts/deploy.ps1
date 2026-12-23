param(
  [ValidateSet('preview', 'production')]
  [string]$EnvironmentName = 'preview',
  [string]$Region = 'us-east-2',
  [Parameter(Mandatory = $true)]
  [string]$JobsApiSecret,
  [Parameter(Mandatory = $true)]
  [string]$VapidPublicKey,
  [Parameter(Mandatory = $true)]
  [string]$VapidPrivateKey,
  [string]$VapidSubject = 'mailto:edwinch560@gmail.com'
)

$ErrorActionPreference = 'Stop'
$ServiceDir = Split-Path -Parent $PSScriptRoot
Push-Location $ServiceDir

try {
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
  New-Item -ItemType Directory -Force -Path $ApiDir, $DispDir | Out-Null

  go build -tags lambda.norpc -ldflags='-s -w' -o (Join-Path $ApiDir 'bootstrap') ./cmd/jobs-api
  if ($LASTEXITCODE -ne 0) { throw 'Falló build de jobs-api' }

  go build -tags lambda.norpc -ldflags='-s -w' -o (Join-Path $DispDir 'bootstrap') ./cmd/reminder-dispatcher
  if ($LASTEXITCODE -ne 0) { throw 'Falló build de reminder-dispatcher' }

  Remove-Item Env:GOOS, Env:GOARCH, Env:CGO_ENABLED -ErrorAction SilentlyContinue

  Compress-Archive -Path (Join-Path $ApiDir 'bootstrap') -DestinationPath (Join-Path $BinDir 'jobs-api.zip') -Force
  Compress-Archive -Path (Join-Path $DispDir 'bootstrap') -DestinationPath (Join-Path $BinDir 'reminder-dispatcher.zip') -Force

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

  Write-Host "4/4 Desplegando stack solodev-jobs-$EnvironmentName..." -ForegroundColor Cyan
  aws cloudformation deploy `
    --template-file $PackagedTemplate `
    --stack-name "solodev-jobs-$EnvironmentName" `
    --region $Region `
    --capabilities CAPABILITY_IAM `
    --parameter-overrides `
      "EnvironmentName=$EnvironmentName" `
      "JobsApiSecret=$JobsApiSecret" `
      "VapidPublicKey=$VapidPublicKey" `
      "VapidPrivateKey=$VapidPrivateKey" `
      "VapidSubject=$VapidSubject" `
      'Timezone=America/La_Paz'
  if ($LASTEXITCODE -ne 0) { throw 'Falló cloudformation deploy' }

  $ApiUrl = (aws cloudformation describe-stacks `
    --stack-name "solodev-jobs-$EnvironmentName" `
    --region $Region `
    --query "Stacks[0].Outputs[?OutputKey=='JobsApiUrl'].OutputValue" `
    --output text).Trim()

  Write-Host "`nDespliegue completado." -ForegroundColor Green
  Write-Host "JOBS_API_URL=$ApiUrl"
} finally {
  Pop-Location
}
