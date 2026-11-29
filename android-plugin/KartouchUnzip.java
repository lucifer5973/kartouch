package com.jarvis.retroarcade;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.FilterInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Décompression d'un jeu .zip pour le lecteur Android (Java pur, testable sans Android).
 * Protections contre les archives piégées : noms aplatis (aucun « ../ » ni sous-dossier),
 * fichiers cachés ignorés, 200 fichiers et 4 Go décompressés au plus.
 */
public final class KartouchUnzip {
    public static final int MAX_FILES = 200;
    public static final long MAX_BYTES = 4L * 1024 * 1024 * 1024;

    private KartouchUnzip() {}

    /** Progression : octets de l'archive déjà lus (à comparer à sa taille). */
    public interface Progress { void onProgress(long readBytes); }

    /** Fichiers d'accompagnement jamais utiles pour jouer : ignorés (décompression plus rapide). */
    static boolean isJunk(String name) {
        return name.matches("(?i).*\\.(txt|nfo|diz|url|htm|html|pdf|jpg|jpeg|png|gif|bmp|webp|md|rtf|doc|docx|ini)$");
    }

    /** Extrait l'archive dans dir (qui doit exister) ; renvoie le nombre de fichiers écrits. */
    public static int extract(InputStream raw, File dir) throws IOException { return extract(raw, dir, MAX_BYTES, null); }
    public static int extract(InputStream raw, File dir, Progress progress) throws IOException { return extract(raw, dir, MAX_BYTES, progress); }
    static int extract(InputStream raw, File dir, long maxBytes) throws IOException { return extract(raw, dir, maxBytes, null); }

    static int extract(InputStream raw, File dir, long maxBytes, final Progress progress) throws IOException {
        // V90 — compteur des octets lus dans l'archive, pour afficher un pourcentage.
        InputStream counted = new FilterInputStream(raw) {
            long n = 0, last = 0;
            private void tick(long k) { if (k > 0) { n += k; if (progress != null && n - last >= (1 << 20)) { last = n; progress.onProgress(n); } } }
            @Override public int read() throws IOException { int b = super.read(); if (b >= 0) tick(1); return b; }
            @Override public int read(byte[] b, int off, int len) throws IOException { int k = super.read(b, off, len); tick(k); return k; }
        };
        raw = counted;
        String base = dir.getCanonicalPath() + File.separator;
        long total = 0;
        int count = 0;
        byte[] buf = new byte[1 << 20]; // 1 Mo à la fois : beaucoup plus rapide sur téléphone
        try (ZipInputStream zin = new ZipInputStream(new BufferedInputStream(raw, 1 << 20))) {
            ZipEntry e;
            while ((e = zin.getNextEntry()) != null) {
                if (e.isDirectory()) continue;
                String name = e.getName().replace('\\', '/');
                name = name.substring(name.lastIndexOf('/') + 1).trim();
                if (name.isEmpty() || name.startsWith(".") || isJunk(name)) continue;
                File f = new File(dir, name);
                if (!f.getCanonicalPath().startsWith(base)) continue;
                if (++count > MAX_FILES) throw new IOException("trop de fichiers dans l'archive");
                try (OutputStream os = new BufferedOutputStream(new FileOutputStream(f), 1 << 20)) {
                    int n;
                    while ((n = zin.read(buf)) > 0) {
                        total += n;
                        if (total > maxBytes) throw new IOException("archive trop grosse une fois décompressée");
                        os.write(buf, 0, n);
                    }
                }
            }
        }
        if (count == 0) throw new IOException("archive vide ou illisible");
        return count;
    }

    public static void deleteTree(File f) {
        if (f == null) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        f.delete();
    }
}
