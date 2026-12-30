package com.riseos.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Android Keystore-backed AES-256-GCM storage for the session Bearer token.
 * Plaintext tokens are never persisted to SharedPreferences or WebView localStorage.
 */
@CapacitorPlugin(name = "SecureToken")
public class SecureTokenPlugin extends Plugin {
    private static final String ANDROID_KEYSTORE = "AndroidKeyStore";
    private static final String KEY_ALIAS = "rise_os_session_key_v1";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int GCM_TAG_BITS = 128;

    private static final String PREFS_NAME = "rise_os_secure_prefs";
    private static final String PREF_IV = "session_iv";
    private static final String PREF_CT = "session_ct";

    private final Object lock = new Object();

    private SecretKey getOrCreateKey() throws Exception {
        KeyStore ks = KeyStore.getInstance(ANDROID_KEYSTORE);
        ks.load(null);
        if (ks.containsAlias(KEY_ALIAS)) {
            KeyStore.Entry entry = ks.getEntry(KEY_ALIAS, null);
            if (entry instanceof KeyStore.SecretKeyEntry) {
                return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
            }
            // Unexpected entry type under our alias: recreate cleanly
            ks.deleteEntry(KEY_ALIAS);
        }
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE);
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(true)
                .build();
        kg.init(spec);
        return kg.generateKey();
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void set(PluginCall call) {
        synchronized (lock) {
            String token = call.getString("token");
            if (token == null || token.trim().isEmpty()) {
                prefs().edit().remove(PREF_IV).remove(PREF_CT).commit();
                call.resolve();
                return;
            }
            try {
                SecretKey key = getOrCreateKey();
                Cipher cipher = Cipher.getInstance(TRANSFORMATION);
                cipher.init(Cipher.ENCRYPT_MODE, key);
                byte[] iv = cipher.getIV();
                byte[] ciphertext = cipher.doFinal(token.trim().getBytes(StandardCharsets.UTF_8));
                boolean saved = prefs().edit()
                        .putString(PREF_IV, Base64.encodeToString(iv, Base64.NO_WRAP))
                        .putString(PREF_CT, Base64.encodeToString(ciphertext, Base64.NO_WRAP))
                        .commit();
                if (!saved) {
                    call.reject("Could not persist encrypted session token.");
                    return;
                }
                call.resolve();
            } catch (Exception e) {
                call.reject("Could not encrypt session token.");
            }
        }
    }

    @PluginMethod
    public void get(PluginCall call) {
        synchronized (lock) {
            JSObject ret = new JSObject();
            SharedPreferences p = prefs();
            String ivB64 = p.getString(PREF_IV, null);
            String ctB64 = p.getString(PREF_CT, null);
            if (ivB64 == null || ctB64 == null) {
                ret.put("token", JSObject.NULL);
                call.resolve(ret);
                return;
            }
            try {
                KeyStore ks = KeyStore.getInstance(ANDROID_KEYSTORE);
                ks.load(null);
                if (!ks.containsAlias(KEY_ALIAS)) {
                    p.edit().remove(PREF_IV).remove(PREF_CT).commit();
                    ret.put("token", JSObject.NULL);
                    call.resolve(ret);
                    return;
                }
                KeyStore.Entry entry = ks.getEntry(KEY_ALIAS, null);
                if (!(entry instanceof KeyStore.SecretKeyEntry)) {
                    p.edit().remove(PREF_IV).remove(PREF_CT).commit();
                    ret.put("token", JSObject.NULL);
                    call.resolve(ret);
                    return;
                }
                byte[] iv = Base64.decode(ivB64, Base64.NO_WRAP);
                byte[] ct = Base64.decode(ctB64, Base64.NO_WRAP);
                if (iv.length != 12 || ct.length == 0) {
                    p.edit().remove(PREF_IV).remove(PREF_CT).commit();
                    ret.put("token", JSObject.NULL);
                    call.resolve(ret);
                    return;
                }
                SecretKey key = ((KeyStore.SecretKeyEntry) entry).getSecretKey();
                Cipher cipher = Cipher.getInstance(TRANSFORMATION);
                cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
                String token = new String(cipher.doFinal(ct), StandardCharsets.UTF_8);
                ret.put("token", token);
                call.resolve(ret);
            } catch (Exception e) {
                // Keystore invalidated or tampered ciphertext: wipe safely so user can sign in again
                p.edit().remove(PREF_IV).remove(PREF_CT).commit();
                ret.put("token", JSObject.NULL);
                call.resolve(ret);
            }
        }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        synchronized (lock) {
            prefs().edit().remove(PREF_IV).remove(PREF_CT).commit();
            call.resolve();
        }
    }
}
