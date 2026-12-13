package com.nurseseed.studio;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Per-install encrypting storage. File name is authenticated to prevent record substitution. */
final class Vault {
    private final File root;
    private static final String ALIAS = "nurseseed.workspace.v1";

    Vault(Context context) { root = context.getNoBackupFilesDir(); }

    private SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey)store.getKey(ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build());
        return generator.generateKey();
    }

    // Use a short, unique per-file key for bulk data. AndroidKeyStore secures the wrapping key.
    private Cipher wrapper(int mode, byte[] iv, String name) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        if (iv == null) c.init(mode, key());
        else c.init(mode, key(), new GCMParameterSpec(128, iv));
        c.updateAAD(name.getBytes(StandardCharsets.UTF_8));
        return c;
    }

    synchronized String get(String name) throws Exception {
        AtomicFile file = new AtomicFile(new File(root, name));
        byte[] bytes;
        try { bytes = file.readFully(); }
        catch (java.io.FileNotFoundException e) {
            if (file.getBaseFile().exists()) throw e;
            return "";
        }
        if (bytes.length < 88) throw new IOException("本机加密数据损坏。");
        Cipher header = wrapper(Cipher.DECRYPT_MODE, Arrays.copyOfRange(bytes,0,12), name);
        byte[] key = header.doFinal(bytes,12,48);
        Cipher data = Cipher.getInstance("AES/GCM/NoPadding");
        data.init(Cipher.DECRYPT_MODE, new javax.crypto.spec.SecretKeySpec(key,"AES"),
            new GCMParameterSpec(128, bytes,60,12));
        return new String(data.doFinal(bytes,72,bytes.length-72), StandardCharsets.UTF_8);
    }

    synchronized void put(String name, String value) throws Exception {
        byte[] fileKey = new byte[32];
        new java.security.SecureRandom().nextBytes(fileKey);
        Cipher header = wrapper(Cipher.ENCRYPT_MODE,null,name);
        Cipher data = Cipher.getInstance("AES/GCM/NoPadding");
        data.init(Cipher.ENCRYPT_MODE, new javax.crypto.spec.SecretKeySpec(fileKey,"AES"));
        if(header.getIV().length != 12 || data.getIV().length != 12) throw new IOException("设备不支持加密存储。");
        AtomicFile file = new AtomicFile(new File(root,name));
        FileOutputStream out = file.startWrite();
        try {
            out.write(header.getIV());
            out.write(header.doFinal(fileKey));
            out.write(data.getIV());
            out.write(data.doFinal(value.getBytes(StandardCharsets.UTF_8)));
            file.finishWrite(out);
        } catch (Exception err) {
            file.failWrite(out);
            throw err;
        }
    }
}
