package com.solodev.app.feature.nutrition

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.FlashOff
import androidx.compose.material.icons.outlined.FlashOn
import androidx.compose.material.icons.outlined.QrCodeScanner
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import com.solodev.app.core.design.CategoryTone
import com.solodev.app.core.design.RadiusMd
import com.solodev.app.core.design.SoloAccentButton
import com.solodev.app.core.design.SoloDevTheme
import com.solodev.app.core.design.SoloPrimaryButton
import com.solodev.app.core.design.SoloTextField
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

@Composable
fun BarcodeScannerDialog(
  onBarcodeDetected: (String) -> Unit,
  onDismiss: () -> Unit,
) {
  val colors = SoloDevTheme.colors
  val context = LocalContext.current
  val lifecycleOwner = LocalLifecycleOwner.current

  var hasPermission by remember {
    mutableStateOf(
      ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
        PackageManager.PERMISSION_GRANTED,
    )
  }
  var torchOn by remember { mutableStateOf(false) }
  var boundCamera by remember { mutableStateOf<Camera?>(null) }
  var manualCode by remember { mutableStateOf("") }
  val fired = remember { AtomicBoolean(false) }

  val permissionLauncher = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.RequestPermission(),
  ) { granted ->
    hasPermission = granted
  }

  LaunchedEffect(Unit) {
    if (!hasPermission) {
      permissionLauncher.launch(Manifest.permission.CAMERA)
    }
  }

  Dialog(
    onDismissRequest = onDismiss,
    properties = DialogProperties(usePlatformDefaultWidth = false),
  ) {
    Column(
      modifier = Modifier
        .fillMaxSize()
        .background(colors.bgCanvas)
        .statusBarsPadding()
        .navigationBarsPadding()
        .imePadding(),
    ) {
      // Top bar
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Row(
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          Icon(Icons.Outlined.QrCodeScanner, contentDescription = null, tint = colors.nutrition.icon)
          Text("Escanear código", style = MaterialTheme.typography.titleMedium, color = colors.textPrimary)
        }
        Row {
          if (hasPermission) {
            IconButton(
              onClick = {
                torchOn = !torchOn
                boundCamera?.cameraControl?.enableTorch(torchOn)
              },
            ) {
              Icon(
                if (torchOn) Icons.Outlined.FlashOn else Icons.Outlined.FlashOff,
                contentDescription = "Linterna",
                tint = if (torchOn) colors.statusWarning else colors.textSecondary,
              )
            }
          }
          IconButton(onClick = onDismiss) {
            Icon(Icons.Outlined.Close, contentDescription = "Cerrar", tint = colors.textPrimary)
          }
        }
      }

      // Camera preview or permission prompt
      Box(
        modifier = Modifier
          .weight(1f)
          .fillMaxWidth()
          .background(Color.Black),
        contentAlignment = Alignment.Center,
      ) {
        if (hasPermission) {
          val executor = remember { Executors.newSingleThreadExecutor() }
          val scanner = remember {
            val opts = BarcodeScannerOptions.Builder()
              .setBarcodeFormats(
                Barcode.FORMAT_EAN_13,
                Barcode.FORMAT_EAN_8,
                Barcode.FORMAT_UPC_A,
                Barcode.FORMAT_UPC_E,
                Barcode.FORMAT_CODE_128,
              )
              .build()
            BarcodeScanning.getClient(opts)
          }

          DisposableEffect(Unit) {
            onDispose {
              scanner.close()
              executor.shutdown()
            }
          }

          AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { ctx ->
              val previewView = PreviewView(ctx)
              val providerFuture = ProcessCameraProvider.getInstance(ctx)
              providerFuture.addListener({
                val provider = providerFuture.get()
                val preview = Preview.Builder().build().also {
                  it.setSurfaceProvider(previewView.surfaceProvider)
                }
                val analysis = ImageAnalysis.Builder()
                  .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                  .build()

                analysis.setAnalyzer(executor) { imageProxy ->
                  val mediaImage = imageProxy.image
                  if (mediaImage != null && !fired.get()) {
                    val input = InputImage.fromMediaImage(mediaImage, imageProxy.imageInfo.rotationDegrees)
                    scanner.process(input)
                      .addOnSuccessListener { barcodes ->
                        val firstVal = barcodes.firstOrNull { !it.rawValue.isNullOrBlank() }?.rawValue?.trim()
                        if (!firstVal.isNullOrBlank() && fired.compareAndSet(false, true)) {
                          onBarcodeDetected(firstVal)
                        }
                      }
                      .addOnCompleteListener {
                        imageProxy.close()
                      }
                  } else {
                    imageProxy.close()
                  }
                }

                try {
                  provider.unbindAll()
                  boundCamera = provider.bindToLifecycle(
                    lifecycleOwner,
                    CameraSelector.DEFAULT_BACK_CAMERA,
                    preview,
                    analysis,
                  )
                } catch (_: Exception) {
                  // Fallback to manual entry below
                }
              }, ContextCompat.getMainExecutor(ctx))
              previewView
            },
          )

          // Reticle overlay
          Box(
            modifier = Modifier
              .size(width = 250.dp, height = 140.dp)
              .border(BorderStroke(2.dp, colors.nutrition.icon), RadiusMd),
          )
        } else {
          Column(
            modifier = Modifier.padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
          ) {
            Text(
              "Permiso de cámara necesario para escanear códigos de barras.",
              style = MaterialTheme.typography.bodyMedium,
              color = Color.White,
            )
            SoloAccentButton(
              text = "Conceder permiso",
              tone = CategoryTone.NUTRITION,
              onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) },
            )
          }
        }
      }

      // Always-available manual fallback
      Surface(
        color = colors.surface1,
        border = BorderStroke(1.dp, colors.borderSubtle),
      ) {
        Column(
          modifier = Modifier
            .fillMaxWidth()
            .padding(16.dp),
          verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          SoloTextField(
            value = manualCode,
            onValueChange = { manualCode = it.filter { ch -> ch.isDigit() } },
            label = "O escribe el código manualmente (EAN / UPC)",
            placeholder = "Ej. 7771234567890",
            keyboardOptions = KeyboardOptions(
              keyboardType = KeyboardType.Number,
              imeAction = ImeAction.Search,
            ),
            keyboardActions = KeyboardActions(
              onSearch = { if (manualCode.length >= 6) onBarcodeDetected(manualCode.trim()) },
            ),
          )
          Spacer(modifier = Modifier.height(2.dp))
          SoloPrimaryButton(
            text = "Buscar código",
            enabled = manualCode.length >= 6,
            onClick = { onBarcodeDetected(manualCode.trim()) },
            modifier = Modifier.fillMaxWidth(),
          )
        }
      }
    }
  }
}
