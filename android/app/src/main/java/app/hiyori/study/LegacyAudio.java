package app.hiyori.study;

import java.io.*;
import java.math.BigInteger;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

// Only old downloads contain this exact block. See scripts/audio-bytes.cjs.
final class LegacyAudio {
    private static final int SIZE = 44 * 240;
    private static final String HASH = "5432ba26f0320f16386b3e9367b61f6cf8da55ee20ffd5154c71e632f1627ba6";

    static void trim(File file) throws IOException {
        if (file.length() <= SIZE) return;
        try (DataInputStream in = new DataInputStream(new FileInputStream(file))) {
            byte[] block = new byte[SIZE];
            in.readFully(block);
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(block);
            if (!new BigInteger(1, digest).toString(16).equals(HASH)) return;
            File temp = File.createTempFile("audio", ".part", file.getParentFile());
            try {
                try (OutputStream out = new FileOutputStream(temp)) {
                    int count;
                    while ((count = in.read(block)) != -1) out.write(block, 0, count);
                }
                if (!temp.renameTo(file)) throw new IOException("Could not update recording");
            } finally {
                temp.delete();
            }
        } catch (NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
    }
}
