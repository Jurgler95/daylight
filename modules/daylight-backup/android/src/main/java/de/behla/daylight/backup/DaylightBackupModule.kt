package de.behla.daylight.backup

import android.content.Context
import android.net.Uri
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStream
import java.util.zip.CRC32
import java.util.zip.Deflater
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/**
 * Writes the backup ZIP on a background thread: `daylight.json` compressed, every photo stored as
 * it is under `photos/`. The JavaScript thread only hands over the JSON and the photo paths, so a
 * year of photos never holds the app up, in front or in the background. The same layout as
 * `lib/export/archive.ts`, which reads it back.
 */
class DaylightBackupModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("DaylightBackup")

    AsyncFunction("writeZip") Coroutine { target: String, json: String, photos: List<String> ->
      withContext(Dispatchers.IO) {
        open(target).use { output -> writeZip(output, json, photos) }
      }
    }
  }

  /** A `content://` document (a folder picked through Android's storage access) or a `file://` path. */
  private fun open(target: String): OutputStream {
    val uri = Uri.parse(target)
    val stream =
      if (uri.scheme == "content") {
        context.contentResolver.openOutputStream(uri, "wt") ?: throw IllegalStateException("Cannot open $target")
      } else {
        FileOutputStream(File(uri.path ?: target))
      }
    return BufferedOutputStream(stream, 1 shl 16)
  }

  private fun writeZip(output: OutputStream, json: String, photos: List<String>) {
    val zip = ZipOutputStream(output)
    zip.setLevel(Deflater.DEFAULT_COMPRESSION)
    zip.putNextEntry(ZipEntry("daylight.json"))
    zip.write(json.toByteArray(Charsets.UTF_8))
    zip.closeEntry()
    for (path in photos) {
      val file = File(Uri.parse(path).path ?: path)
      // Gone since the export was built (deleted with its entry meanwhile): left out, as the JS side did.
      if (!file.isFile) continue
      val bytes = file.readBytes()
      val crc = CRC32().apply { update(bytes) }
      val entry = ZipEntry("photos/${file.name}").apply {
        method = ZipEntry.STORED
        size = bytes.size.toLong()
        compressedSize = bytes.size.toLong()
        this.crc = crc.value
      }
      zip.putNextEntry(entry)
      zip.write(bytes)
      zip.closeEntry()
    }
    zip.finish()
    zip.flush()
  }
}
