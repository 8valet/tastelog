package app.tastelog.mobile

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.core.database.sqlite.transaction
import java.io.ByteArrayOutputStream
import java.io.File
import java.security.KeyStore
import java.security.MessageDigest
import java.util.UUID
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONObject

/** A single owner's snapshot and pending commands commit together. Call storage methods on IO. */
internal class Vault(context: Context, namespace: String = "library") {
    @Volatile var active: Artwork? = null
        private set
    private val app = context.applicationContext
    private val name = namespace.also { require(it.matches(Regex("[A-Za-z0-9-]{1,64}"))) }
    private val file get() = File(app.noBackupFilesDir, "private-$name.db")
    private val alias = "tastelog-mobile-vault-v1-$name"
    private fun keys() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    private fun key(create: Boolean): SecretKey {
        (keys().getKey(alias, null) as? SecretKey)?.let { return it }
        check(create)
        val spec = KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build()
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(spec)
            generateKey()
        }
    }

    private fun database() = SQLiteDatabase.openOrCreateDatabase(file, null).apply {
        execSQL("""CREATE TABLE IF NOT EXISTS pages (
            id TEXT NOT NULL, part INTEGER NOT NULL, total INTEGER NOT NULL, token TEXT NOT NULL,
            touched INTEGER NOT NULL, payload BLOB NOT NULL, PRIMARY KEY(id, part))""")
    }

    // Independent authenticated pages keep every row below CursorWindow limits. The shared random
    // token, count, index and purpose prevent mixing pages across writes or reordering their bytes.
    private fun SQLiteDatabase.store(key: SecretKey, id: String, bytes: ByteArray) {
        val count = (bytes.size - 1) / CHUNK + 1
        val token = UUID.randomUUID().toString()
        val now = System.currentTimeMillis()
        delete("pages", "id=?", arrayOf(id))
        repeat(count) { part ->
            val start = part * CHUNK
            val encrypted = Cipher.getInstance("AES/GCM/NoPadding").run {
                init(Cipher.ENCRYPT_MODE, key)
                check(iv.size == 12)
                updateAAD("$id:$token:$part:$count".toByteArray())
                iv + doFinal(bytes, start, minOf(CHUNK, bytes.size - start))
            }
            execSQL("INSERT INTO pages VALUES (?,?,?,?,?,?)", arrayOf(id, part, count, token, now, encrypted))
        }
    }

    private fun SQLiteDatabase.retrieve(key: SecretKey, id: String): ByteArray? =
        rawQuery("SELECT part, total, token, payload FROM pages WHERE id=? ORDER BY part", arrayOf(id)).use { rows ->
            if (!rows.moveToFirst()) return@use null
            val token = rows.getString(2)
            val count = rows.count
            val result = ByteArrayOutputStream()
            do {
                val part = rows.position
                check(rows.getInt(0) == part && rows.getInt(1) == count && rows.getString(2) == token)
                val blob = rows.getBlob(3)
                val decoded = Cipher.getInstance("AES/GCM/NoPadding").run {
                    init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, blob, 0, 12))
                    updateAAD("$id:$token:$part:$count".toByteArray())
                    doFinal(blob, 12, blob.size - 12)
                }
                result.write(decoded)
            } while (rows.moveToNext())
            result.toByteArray()
        }

    @Synchronized fun write(origin: String, doc: JSONObject) {
        require(origin.isNotBlank())
        val meta = JSONObject().put("origin", origin)
            .put("pending", (doc.optJSONArray("pending")?.length() ?: 0) > 0)
        val data = ByteArrayOutputStream()
        GZIPOutputStream(data).bufferedWriter().use { it.write(doc.toString()) }
        val secret = key(create = true)
        database().use { db ->
            db.transaction {
                store(secret, "owner", meta.toString().toByteArray())
                delete("pages", "id LIKE 'doc-%'", null)
                store(secret, "doc-" + digest(origin), data.toByteArray())
            }
        }
    }

    @Synchronized fun read(origin: String): JSONObject? {
        if (!file.exists()) return null
        val bytes = database().use { db ->
            db.retrieve(key(create = false), "doc-" + digest(origin))
        } ?: return null
        return JSONObject(GZIPInputStream(bytes.inputStream()).bufferedReader().use { it.readText() })
    }

    @Synchronized fun pendingOrigin(): String? {
        if (!file.exists()) return null
        val meta = database().use { db -> db.retrieve(key(create = false), "owner") } ?: return null
        val owner = JSONObject(meta.decodeToString())
        return owner.getString("origin").takeIf { owner.getBoolean("pending") }
    }

    fun activate(origin: String) {
        require(origin.isNotBlank())
        if (active?.let { it.vault === this && it.origin == origin } == true) return
        val previous = active
        active = Artwork(app, this, origin)
        previous?.stop()
    }

    fun deactivate() {
        val previous = active?.takeIf { it.vault === this } ?: return
        active = null
        previous.stop()
    }

    @Synchronized fun clear() {
        deactivate()
        try {
            keys().deleteEntry(alias)
        } finally {
            if (file.exists()) check(SQLiteDatabase.deleteDatabase(file))
        }
    }

    @Synchronized internal fun cover(session: Artwork, url: String): ByteArray? {
        if (active !== session || !file.exists()) return null
        val id = session.artId(url)
        return database().use { db ->
            val bytes = db.retrieve(key(create = false), id) ?: return@use null
            db.execSQL("UPDATE pages SET touched=? WHERE id=?", arrayOf<Any>(System.currentTimeMillis(), id))
            bytes
        }
    }

    @Synchronized internal fun rememberCover(session: Artwork, url: String, data: ByteArray) {
        if (active !== session || data.isEmpty() || data.size > MAX_COVER) return
        val secret = key(create = true)
        database().use { db ->
            db.transaction {
                store(secret, session.artId(url), data)
                val stale = mutableListOf<String>()
                rawQuery("""SELECT id, SUM(length(payload)) FROM pages WHERE id LIKE 'art-%'
                    GROUP BY id ORDER BY MAX(touched) DESC""", null).use { rows ->
                    var bytes = 0L
                    while (rows.moveToNext()) {
                        bytes += rows.getLong(1)
                        if (bytes > 32L * 1024 * 1024 || rows.position >= 256) stale.add(rows.getString(0))
                    }
                }
                stale.forEach { delete("pages", "id=?", arrayOf(it)) }
            }
        }
    }

    private fun digest(value: String) = Base64.encodeToString(
        MessageDigest.getInstance("SHA-256").digest(value.toByteArray()), Base64.NO_WRAP
    )
    private fun Artwork.artId(url: String) = "art-" + digest("$origin\n$url")

    companion object {
        private const val CHUNK = 256 * 1024
        const val MAX_COVER = 2 * 1024 * 1024
    }
}
