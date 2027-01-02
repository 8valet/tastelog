package app.tastelog.mobile

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import androidx.annotation.RequiresApi
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.PublicKey
import java.security.SecureRandom
import java.security.Signature
import java.security.spec.ECGenParameterSpec

// Bind each prompt to a new nonce. This signing key never encrypts library data.
internal class UnlockChallenge(val signer: Signature, private val publicKey: PublicKey) {
    private val nonce = ByteArray(32).also { SecureRandom().nextBytes(it) }
    private var consumed = false

    fun verify(authenticated: Signature?): Boolean {
        if (consumed || authenticated !== signer) return false
        consumed = true
        signer.update(nonce)
        val proof = signer.sign()
        return Signature.getInstance("SHA256withECDSA").run {
            initVerify(publicKey)
            update(nonce)
            verify(proof)
        }
    }
}

@RequiresApi(30)
internal fun newUnlockChallenge(): UnlockChallenge {
    val alias = "tastelog-app-lock-v1"
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    fun createSigner(): UnlockChallenge {
        if (!store.containsAlias(alias)) {
            val spec = KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN)
                .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
                .setDigests(KeyProperties.DIGEST_SHA256)
                .setUserAuthenticationRequired(true)
                .setUserAuthenticationParameters(0,
                    KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL)
                .build()
            KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore").run {
                initialize(spec)
                generateKeyPair()
            }
        }
        val signer = Signature.getInstance("SHA256withECDSA")
        signer.initSign(store.getKey(alias, null) as PrivateKey)
        return UnlockChallenge(signer, store.getCertificate(alias).publicKey)
    }
    return try {
        createSigner()
    } catch (_: KeyPermanentlyInvalidatedException) {
        // A reset device credential invalidates this key. Its replacement still requires a fresh prompt.
        store.deleteEntry(alias)
        createSigner()
    }
}
