package com.solodev.app.feature.ai

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Records PCM audio purely in RAM (never writes audio files to disk) and wraps it in a WAV container.
 * Hard-capped at 60 seconds and 3.8 MB to stay under the server's 4 MB limit.
 */
class InMemoryWavRecorder(
  private val sampleRate: Int = DEFAULT_SAMPLE_RATE,
) {
  private val recording = AtomicBoolean(false)
  private var audioRecord: AudioRecord? = null
  private var workerThread: Thread? = null
  private var pcmBuffer: ByteArrayOutputStream? = null

  val isRecording: Boolean
    get() = recording.get()

  @SuppressLint("MissingPermission")
  fun start(onAutoStopped: (ByteArray) -> Unit): Result<Unit> {
    if (recording.get()) return Result.success(Unit)
    val channelConfig = AudioFormat.CHANNEL_IN_MONO
    val audioFormat = AudioFormat.ENCODING_PCM_16BIT
    val minBuffer = AudioRecord.getMinBufferSize(sampleRate, channelConfig, audioFormat)
    if (minBuffer <= 0) {
      return Result.failure(IllegalStateException("El micrófono no está disponible en este dispositivo."))
    }

    val bufferSize = maxOf(minBuffer * 2, 4096)
    val record = try {
      AudioRecord(
        MediaRecorder.AudioSource.MIC,
        sampleRate,
        channelConfig,
        audioFormat,
        bufferSize,
      )
    } catch (e: Exception) {
      return Result.failure(e)
    }

    if (record.state != AudioRecord.STATE_INITIALIZED) {
      runCatching { record.release() }
      return Result.failure(IllegalStateException("No se pudo inicializar el micrófono."))
    }

    val out = ByteArrayOutputStream(64 * 1024)
    pcmBuffer = out
    audioRecord = record
    recording.set(true)

    try {
      record.startRecording()
    } catch (e: Exception) {
      recording.set(false)
      runCatching { record.release() }
      audioRecord = null
      pcmBuffer = null
      return Result.failure(e)
    }

    val startedAt = System.currentTimeMillis()
    val maxPcmBytes = MAX_WAV_BYTES - WAV_HEADER_BYTES
    val readBuf = ByteArray(bufferSize)

    workerThread = Thread {
      var hitLimit = false
      try {
        while (recording.get()) {
          val elapsedMs = System.currentTimeMillis() - startedAt
          if (elapsedMs >= MAX_DURATION_MS || out.size() >= maxPcmBytes) {
            hitLimit = true
            break
          }
          val read = record.read(readBuf, 0, readBuf.size)
          if (read > 0) {
            val allowed = minOf(read, maxPcmBytes - out.size())
            if (allowed > 0) {
              out.write(readBuf, 0, allowed)
            }
          }
        }
      } finally {
        if (hitLimit && recording.compareAndSet(true, false)) {
          val wavBytes = finalizeAndRelease()
          onAutoStopped(wavBytes)
        }
      }
    }.apply {
      name = "solodev-in-memory-audio"
      start()
    }

    return Result.success(Unit)
  }

  fun stopAndGetWav(): ByteArray {
    if (!recording.compareAndSet(true, false)) {
      return ByteArray(0)
    }
    workerThread?.join(1500)
    return finalizeAndRelease()
  }

  fun cancel() {
    recording.set(false)
    workerThread?.join(1000)
    releaseResources()
    pcmBuffer = null
  }

  @Synchronized
  private fun finalizeAndRelease(): ByteArray {
    val pcm = pcmBuffer?.toByteArray() ?: ByteArray(0)
    pcmBuffer?.reset()
    pcmBuffer = null
    releaseResources()
    if (pcm.isEmpty()) return ByteArray(0)
    return buildWavBytes(pcm, sampleRate = sampleRate, channels = 1, bitsPerSample = 16)
  }

  private fun releaseResources() {
    val record = audioRecord
    audioRecord = null
    workerThread = null
    if (record != null) {
      runCatching {
        if (record.recordingState == AudioRecord.RECORDSTATE_RECORDING) {
          record.stop()
        }
      }
      runCatching { record.release() }
    }
  }

  companion object {
    const val DEFAULT_SAMPLE_RATE = 16_000
    const val MAX_DURATION_MS = 60_000L
    const val MAX_WAV_BYTES = 3_800_000
    const val WAV_HEADER_BYTES = 44

    /**
     * Prepends a standard 44-byte RIFF/WAVE header matching the server's audio-magic detection.
     */
    fun buildWavBytes(
      pcmData: ByteArray,
      sampleRate: Int = DEFAULT_SAMPLE_RATE,
      channels: Int = 1,
      bitsPerSample: Int = 16,
    ): ByteArray {
      val byteRate = sampleRate * channels * (bitsPerSample / 8)
      val blockAlign = (channels * (bitsPerSample / 8)).toShort()
      val totalDataLen = pcmData.size + 36
      val buffer = ByteBuffer.allocate(WAV_HEADER_BYTES + pcmData.size).order(ByteOrder.LITTLE_ENDIAN)

      // RIFF chunk descriptor
      buffer.put('R'.code.toByte())
      buffer.put('I'.code.toByte())
      buffer.put('F'.code.toByte())
      buffer.put('F'.code.toByte())
      buffer.putInt(totalDataLen)
      buffer.put('W'.code.toByte())
      buffer.put('A'.code.toByte())
      buffer.put('V'.code.toByte())
      buffer.put('E'.code.toByte())

      // fmt sub-chunk
      buffer.put('f'.code.toByte())
      buffer.put('m'.code.toByte())
      buffer.put('t'.code.toByte())
      buffer.put(' '.code.toByte())
      buffer.putInt(16) // PCM subchunk size
      buffer.putShort(1) // PCM format
      buffer.putShort(channels.toShort())
      buffer.putInt(sampleRate)
      buffer.putInt(byteRate)
      buffer.putShort(blockAlign)
      buffer.putShort(bitsPerSample.toShort())

      // data sub-chunk
      buffer.put('d'.code.toByte())
      buffer.put('a'.code.toByte())
      buffer.put('t'.code.toByte())
      buffer.put('a'.code.toByte())
      buffer.putInt(pcmData.size)
      buffer.put(pcmData)

      return buffer.array()
    }
  }
}
