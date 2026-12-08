package de.behla.daylight.backup

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.io.OutputStream
import java.util.zip.CRC32
import java.util.zip.Deflater
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/**
 * Writes the backup ZIP on a background thread: `daylight.json` compressed, every photo stored as
 * it is under `photos/`. The JavaScript thread only hands over the JSON and the photo paths, so a
 * year of photos never holds the app up, in front or in the background.
 *
 * The entry names are binding: they must stay `ARCHIVE_JSON` and `ARCHIVE_PHOTOS` of
 * `lib/export/archive.ts`, which reads the ZIP back on import and writes the same layout where this
 * module is missing. `lib/export/__tests__/fixtures/module-backup.zip` was written by this module
 * and is read back by the tests.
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

    AsyncFunction("rename") Coroutine { target: String, name: String ->
      withContext(Dispatchers.IO) { rename(target, name) }
    }
  }

  /**
   * A `content://` document (a folder picked through Android's storage access) or a `file://` path.
   * Opened with "w" like expo-file-system: the document was just created, there is nothing to cut off.
   */
  private fun open(target: String): OutputStream {
    val uri = Uri.parse(target)
    val stream =
      if (uri.scheme == "content") {
        context.contentResolver.openOutputStream(uri, "w") ?: throw IllegalStateException("Cannot open $target")
      } else {
        FileOutputStream(File(uri.path ?: target))
      }
    return BufferedOutputStream(stream, 1 shl 16)
  }

  /**
   * Renames `target` in its folder and returns the name it has now. Android's own storage provider
   * takes the name as it is, but adds " (1)" when it is taken, so the caller compares. Throws when the
   * provider cannot rename (some providers do not support it).
   */
  private fun rename(target: String, name: String): String {
    val uri = Uri.parse(target)
    if (uri.scheme == "content") {
      val renamed = DocumentsContract.renameDocument(context.contentResolver, uri, name) ?: uri
      return displayName(renamed) ?: name
    }
    val file = File(uri.path ?: target)
    val renamed = File(file.parentFile, name)
    if (renamed.exists() || !file.renameTo(renamed)) throw IllegalStateException("Cannot rename $target")
    return renamed.name
  }

  private fun displayName(uri: Uri): String? =
    context.contentResolver.query(uri, arrayOf(DocumentsContract.Document.COLUMN_DISPLAY_NAME), null, null, null)?.use { cursor ->
      if (cursor.moveToFirst()) cursor.getString(0) else null
    }

  private fun writeZip(output: OutputStream, json: String, photos: List<String>) {
    val zip = ZipOutputStream(output)
    zip.setLevel(Deflater.DEFAULT_COMPRESSION)
    zip.putNextEntry(ZipEntry("daylight.json"))
    zip.write(json.toByteArray(Charsets.UTF_8))
    zip.closeEntry()
    for (path in photos) {
      val file = File(Uri.parse(path).path ?: path)
      // Gone since the export was built (deleted with its entry meanwhile): left out, as the JS side
      // does. Read whole before the entry starts, so a photo that vanishes now leaves no half entry.
      val bytes =
        try {
          file.readBytes()
        } catch (_: FileNotFoundException) {
          continue
        }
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
