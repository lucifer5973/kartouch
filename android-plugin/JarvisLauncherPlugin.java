package com.jarvis.retroarcade;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.storage.StorageManager;
import android.os.storage.StorageVolume;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.IOException;
import java.io.ByteArrayOutputStream;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Kartouch Launcher — lance les gros jeux dans les émulateurs Android installés par l'utilisateur.
 *
 * Kartouch n'émule rien lui-même ici : il choisit le bon émulateur, lui transmet le jeu
 * (URI content:// avec autorisation de lecture temporaire) et l'émulateur fait le reste.
 *
 * Ordre de lancement pour une console :
 *  1. profils connus (paquet + activité + façon de passer le jeu) ;
 *  2. découverte : apps installées capables d'ouvrir le fichier, reconnues par leur nom ;
 *  3. sinon erreur NO_ENGINE (l'interface propose d'installer l'émulateur).
 */
@CapacitorPlugin(name = "JarvisLauncher", permissions = {
    // V147 — lire les jeux d'une clé USB sur les télés sans sélecteur de fichiers (Fire TV, certaines Android TV)
    @Permission(alias = "storage", strings = { Manifest.permission.READ_EXTERNAL_STORAGE })
})
public class JarvisLauncherPlugin extends Plugin {

    // ---------- Profils d'émulateurs ----------
    private static final String MODE_VIEW = "view";            // ACTION_VIEW + data = jeu
    private static final String MODE_EXTRA = "extra";          // extra String = URI du jeu
    private static final String MODE_EXTRA_ARRAY = "extraArray"; // extra String[] = URI du jeu

    private static final class Profile {
        final String engine, label, pkg, activity, mode, extraKey;
        Profile(String engine, String label, String pkg, String activity, String mode, String extraKey) {
            this.engine = engine; this.label = label; this.pkg = pkg; this.activity = activity; this.mode = mode; this.extraKey = extraKey;
        }
    }

    private static final List<Profile> PROFILES = new ArrayList<>();
    private static final Map<String, Pattern> LABELS = new LinkedHashMap<>();
    static {
        // PSP
        PROFILES.add(new Profile("ppsspp", "PPSSPP Gold", "org.ppsspp.ppssppgold", "org.ppsspp.ppsspp.PpssppActivity", MODE_VIEW, null));
        PROFILES.add(new Profile("ppsspp", "PPSSPP", "org.ppsspp.ppsspp", "org.ppsspp.ppsspp.PpssppActivity", MODE_VIEW, null));
        // PS2 (AetherSX2 / NetherSX2 utilisent le même paquet)
        PROFILES.add(new Profile("pcsx2", "NetherSX2 / AetherSX2", "xyz.aethersx2.android", "xyz.aethersx2.android.EmulationActivity", MODE_EXTRA, "bootPath"));
        // PS1
        PROFILES.add(new Profile("duckstation", "DuckStation", "com.github.stenzek.duckstation", "com.github.stenzek.duckstation.EmulationActivity", MODE_EXTRA, "bootPath"));
        // GameCube / Wii : Dolphin refuse ACTION_VIEW sur son activité principale, il attend AutoStartFiles.
        PROFILES.add(new Profile("dolphin", "Dolphin", "org.dolphinemu.dolphinemu", "org.dolphinemu.dolphinemu.ui.main.MainActivity", MODE_EXTRA_ARRAY, "AutoStartFiles"));
        // 3DS
        PROFILES.add(new Profile("azahar", "Lime3DS", "io.github.lime3ds.android", "io.github.lime3ds.android.activities.EmulationActivity", MODE_VIEW, null));

        // Découverte par nom d'app (paquets non confirmés ou nouveaux émulateurs : ARMSX2, Azahar, Flycast…)
        LABELS.put("ppsspp", Pattern.compile("ppsspp", Pattern.CASE_INSENSITIVE));
        LABELS.put("pcsx2", Pattern.compile("armsx2|nethersx2|aethersx2|^play!?$", Pattern.CASE_INSENSITIVE));
        LABELS.put("duckstation", Pattern.compile("duckstation|swanstation", Pattern.CASE_INSENSITIVE));
        LABELS.put("dolphin", Pattern.compile("^dolphin( emulator)?|dolphin mmj", Pattern.CASE_INSENSITIVE));
        LABELS.put("azahar", Pattern.compile("azahar|lime3ds|citra", Pattern.CASE_INSENSITIVE));
        LABELS.put("flycast", Pattern.compile("flycast", Pattern.CASE_INSENSITIVE));
        LABELS.put("vita3k", Pattern.compile("vita3k", Pattern.CASE_INSENSITIVE));
        LABELS.put("cemu", Pattern.compile("^cemu", Pattern.CASE_INSENSITIVE));
    }

    private static final String[] STORE_QUERIES = {
        "ppsspp", "PPSSPP", "pcsx2", "ARMSX2", "duckstation", "DuckStation", "dolphin", "Dolphin Emulator",
        "azahar", "Azahar 3DS", "flycast", "Flycast", "vita3k", "Vita3K", "cemu", "Cemu"
    };

    // ---------- Sélection de fichiers / dossier ----------

    // ---------- rapport de plantage (V83) ----------
    // Si Kartouch se ferme sur une erreur Java (lecteur de jeux compris : même processus), la cause est notée
    // dans un fichier ; au lancement suivant, l'interface l'affiche (méthode lastCrash).
    private static volatile boolean crashHookInstalled = false;

    @Override
    public void load() {
        super.load();
        installCrashHook(getContext().getApplicationContext());
        applyImmersive();
    }

    // ---------- plein écran de l'interface (V88) ----------
    // Sur téléphone et tablette, l'interface Kartouch occupe tout l'écran : barre d'état (heure, batterie) et
    // boutons Android cachés. Un glissement depuis le bord les fait réapparaître un instant. Réglable (setImmersive).
    private boolean immersiveOn() {
        return getContext().getSharedPreferences("retrova", android.content.Context.MODE_PRIVATE).getBoolean("immersive", true);
    }

    private void applyImmersive() {
        final Activity a = getActivity();
        if (a == null) return;
        final boolean on = immersiveOn();
        a.runOnUiThread(() -> setImmersive(a, on));
    }

    static void setImmersive(Activity a, boolean on) {
        try {
            android.view.View decor = a.getWindow().getDecorView();
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                android.view.WindowInsetsController c = decor.getWindowInsetsController();
                if (c == null) c = a.getWindow().getInsetsController();
                if (c == null) return;
                if (on) {
                    c.hide(android.view.WindowInsets.Type.systemBars());
                    c.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                } else c.show(android.view.WindowInsets.Type.systemBars());
            } else {
                decor.setSystemUiVisibility(on
                    ? android.view.View.SYSTEM_UI_FLAG_FULLSCREEN | android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                      | android.view.View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    : android.view.View.SYSTEM_UI_FLAG_VISIBLE);
            }
        } catch (Throwable t) { /* jamais bloquant : au pire, les barres restent visibles */ }
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        applyImmersive(); // retour du lecteur de jeux, d'une autre appli, du sélecteur de fichiers…
    }

    @PluginMethod
    public void setImmersive(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", true));
        getContext().getSharedPreferences("retrova", android.content.Context.MODE_PRIVATE).edit().putBoolean("immersive", on).apply();
        applyImmersive();
        call.resolve(new JSObject().put("on", on));
    }

    @PluginMethod
    public void getImmersive(PluginCall call) { call.resolve(new JSObject().put("on", immersiveOn())); }

    static void installCrashHook(android.content.Context ctx) {
        if (crashHookInstalled || ctx == null) return;
        crashHookInstalled = true;
        final File out = new File(ctx.getFilesDir(), "last-crash.txt");
        final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, ex) -> {
            try (java.io.PrintWriter w = new java.io.PrintWriter(new java.io.FileWriter(out))) {
                w.println(new java.util.Date() + " — Android " + android.os.Build.VERSION.RELEASE + " — " + android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL);
                ex.printStackTrace(w);
            } catch (Throwable ignored) { }
            if (previous != null) previous.uncaughtException(thread, ex);
        });
    }

    @PluginMethod
    public void lastCrash(PluginCall call) {
        File f = new File(getContext().getFilesDir(), "last-crash.txt");
        String text = "";
        if (f.exists()) {
            try (FileInputStream in = new FileInputStream(f)) {
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                byte[] buf = new byte[8192]; int n;
                while ((n = in.read(buf)) > 0 && b.size() < 16384) b.write(buf, 0, n);
                text = b.toString("UTF-8");
            } catch (Exception e) { text = "rapport illisible : " + e.getMessage(); }
            f.delete();
        }
        call.resolve(new JSObject().put("text", text));
    }

    @PluginMethod
    public void pickFiles(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, call.getBoolean("multiple", true));
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, i, "onFilesPicked");
    }

    @ActivityCallback
    private void onFilesPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) { call.resolve(new JSObject().put("files", new JSArray())); return; }
        Intent data = result.getData();
        List<Uri> uris = new ArrayList<>();
        if (data.getClipData() != null) {
            for (int k = 0; k < data.getClipData().getItemCount(); k++) uris.add(data.getClipData().getItemAt(k).getUri());
        } else if (data.getData() != null) {
            uris.add(data.getData());
        }
        JSArray files = new JSArray();
        for (Uri u : uris) {
            persist(u, false);
            files.put(describe(u));
        }
        call.resolve(new JSObject().put("files", files));
    }

    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        // V147 — beaucoup de télés (Fire TV, Mi Box…) n'ont pas de sélecteur de dossier, ou un faux qui ne fait rien :
        // on le dit à l'interface, qui passe alors par la clé USB (usbVolumes / scanPath).
        ResolveInfo ri = getContext().getPackageManager().resolveActivity(i, 0);
        if (ri == null || ri.activityInfo == null || String.valueOf(ri.activityInfo.packageName).contains("frameworkpackagestubs")) {
            call.resolve(new JSObject().put("unsupported", true)); return;
        }
        try { startActivityForResult(call, i, "onFolderPicked"); }
        catch (ActivityNotFoundException e) { call.resolve(new JSObject().put("unsupported", true)); }
    }

    // ---------- V147 : clés USB et cartes mémoire, lues directement ----------
    /** Liste les clés USB / cartes mémoire branchées (chemin lisible par Kartouch). */
    @PluginMethod
    public void usbVolumes(PluginCall call) {
        JSArray out = new JSArray();
        java.util.LinkedHashSet<String> seen = new java.util.LinkedHashSet<>();
        try {
            StorageManager sm = (StorageManager) getContext().getSystemService(android.content.Context.STORAGE_SERVICE);
            if (sm != null) for (StorageVolume v : sm.getStorageVolumes()) {
                if (!v.isRemovable() || !"mounted".equals(v.getState())) continue;
                String path = null;
                if (Build.VERSION.SDK_INT >= 30 && v.getDirectory() != null) path = v.getDirectory().getAbsolutePath();
                else { try { path = (String) v.getClass().getMethod("getPath").invoke(v); } catch (Throwable t) { /* ancien Android */ } }
                if (path != null && seen.add(path)) out.put(new JSObject().put("path", path).put("name", v.getDescription(getContext())));
            }
        } catch (Throwable t) { /* on essaie les chemins connus ci-dessous */ }
        for (String p : new String[] { "/storage/usbotg", "/storage/usbdisk", "/mnt/usb", "/storage/usb" }) {
            File f = new File(p);
            if (f.isDirectory() && seen.add(p)) out.put(new JSObject().put("path", p).put("name", "USB"));
        }
        File storage = new File("/storage");
        File[] kids = storage.listFiles();
        if (kids != null) for (File k : kids) {
            String n = k.getName();
            if (n.matches("[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}") && seen.add(k.getAbsolutePath())) out.put(new JSObject().put("path", k.getAbsolutePath()).put("name", "USB " + n));
        }
        call.resolve(new JSObject().put("volumes", out).put("sdk", Build.VERSION.SDK_INT));
    }

    /** Liste les fichiers d'une clé USB (lecture seule). Demande d'abord l'autorisation « Fichiers ». */
    @PluginMethod
    public void scanPath(PluginCall call) {
        if (call.getString("path") == null) { call.reject("path manquant"); return; }
        if (Build.VERSION.SDK_INT < 33 && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "onStoragePerm"); return;
        }
        doScanPath(call);
    }

    @PermissionCallback
    private void onStoragePerm(PluginCall call) {
        if (getPermissionState("storage") != PermissionState.GRANTED) { call.reject("PERMISSION", "Autorisation « Fichiers » refusée"); return; }
        doScanPath(call);
    }

    private void doScanPath(PluginCall call) {
        final File root = new File(call.getString("path"));
        final int maxFiles = call.getInt("maxFiles", 5000);
        getBridge().execute(() -> {
            JSArray out = new JSArray();
            walkFile(root, "", 0, out, maxFiles);
            if (out.length() == 0 && (root.listFiles() == null))
                call.reject("UNREADABLE", "Kartouch ne peut pas lire cette clé (autorisation ou format de la clé).");
            else call.resolve(new JSObject().put("files", out));
        });
    }

    private void walkFile(File dir, String prefix, int depth, JSArray out, int maxFiles) {
        if (depth > 6 || out.length() >= maxFiles) return;
        File[] list = dir.listFiles();
        if (list == null) return;
        for (File f : list) {
            if (out.length() >= maxFiles) return;
            String n = f.getName();
            if (n.startsWith(".") || ("Android".equals(n) && depth == 0) || "LOST.DIR".equals(n) || "System Volume Information".equals(n)) continue;
            if (f.isDirectory()) walkFile(f, prefix + n + "/", depth + 1, out, maxFiles);
            else out.put(new JSObject().put("uri", Uri.fromFile(f).toString()).put("name", n).put("size", f.length()).put("path", prefix + n));
        }
    }

    @ActivityCallback
    private void onFolderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) { call.resolve(new JSObject()); return; }
        Uri tree = result.getData().getData();
        persist(tree, true);
        call.resolve(new JSObject().put("treeUri", tree.toString()));
    }

    /** Liste récursivement les fichiers d'un dossier choisi avec pickFolder. */
    @PluginMethod
    public void scanFolder(PluginCall call) {
        String treeStr = call.getString("treeUri");
        if (treeStr == null) { call.reject("treeUri manquant"); return; }
        final Uri tree = Uri.parse(treeStr);
        final int maxFiles = call.getInt("maxFiles", 5000);
        getBridge().execute(() -> {
            JSArray out = new JSArray();
            try {
                String rootId = DocumentsContract.getTreeDocumentId(tree);
                walk(tree, rootId, "", 0, out, maxFiles);
                call.resolve(new JSObject().put("files", out));
            } catch (Exception e) {
                call.reject("Lecture du dossier impossible : " + e.getMessage());
            }
        });
    }

    private void walk(Uri tree, String docId, String prefix, int depth, JSArray out, int maxFiles) {
        if (depth > 6 || out.length() >= maxFiles) return;
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId);
        String[] cols = { DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_SIZE };
        try (Cursor c = getContext().getContentResolver().query(children, cols, null, null, null)) {
            if (c == null) return;
            while (c.moveToNext() && out.length() < maxFiles) {
                String id = c.getString(0), name = c.getString(1), mime = c.getString(2);
                long size = c.isNull(3) ? 0 : c.getLong(3);
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                    walk(tree, id, prefix + name + "/", depth + 1, out, maxFiles);
                } else {
                    Uri u = DocumentsContract.buildDocumentUriUsingTree(tree, id);
                    out.put(new JSObject().put("uri", u.toString()).put("name", name).put("size", size).put("path", prefix + name));
                }
            }
        }
    }

    /** Lit un morceau d'un fichier (pour reconnaître la console sans tout charger). */
    /**
     * Décompresse un jeu .zip dans le stockage privé de Kartouch (sans Internet) et renvoie ses fichiers.
     * Fait une seule fois par archive : les lancements suivants réutilisent les fichiers déjà extraits.
     * Protégé contre les archives piégées : noms aplatis (pas de « ../ »), 200 fichiers et 4 Go au plus.
     */
    private void keepScreenOn(boolean on) {
        final Activity a = getActivity();
        if (a == null) return;
        a.runOnUiThread(() -> {
            try {
                if (on) a.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else a.getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } catch (Throwable t) { /* sans gravité */ }
        });
    }

    @PluginMethod
    public void unzip(PluginCall call) {
        String uriStr = call.getString("uri");
        if (uriStr == null) { call.reject("uri manquant"); return; }
        getBridge().execute(() -> {
            File dir = null;
            try {
                Uri uri = Uri.parse(uriStr);
                long zipSize = -1;
                try (ParcelFileDescriptor p = getContext().getContentResolver().openFileDescriptor(uri, "r")) { if (p != null) zipSize = p.getStatSize(); }
                String key = call.getString("name", "jeu").replaceAll("[^A-Za-z0-9._-]", "_") + "_" + zipSize;
                File root = new File(getContext().getFilesDir(), "unzipped");
                dir = new File(root, key);
                File done = new File(dir, ".complete");
                if (!done.exists()) {
                    KartouchUnzip.deleteTree(dir);
                    if (!dir.mkdirs()) throw new IOException("dossier impossible à créer");
                    // Un jeu décompressé pèse un peu plus que son .zip : on vérifie la place avant de commencer.
                    if (zipSize > 0 && root.getUsableSpace() < zipSize + zipSize / 2) throw new IOException("pas assez de place libre (il faut environ " + ((zipSize + zipSize / 2) >> 20) + " Mo)");
                    final long total = zipSize;
                    keepScreenOn(true); // la tablette ne se met pas en veille au milieu
                    try (InputStream raw = getContext().getContentResolver().openInputStream(uri)) {
                        if (raw == null) throw new IOException("fichier illisible");
                        KartouchUnzip.extract(raw, dir, read -> notifyListeners("unzipProgress",
                            new JSObject().put("read", read).put("total", total).put("percent", total > 0 ? Math.min(99, (int) (read * 100 / total)) : -1)));
                    } finally { keepScreenOn(false); }
                    if (!done.createNewFile()) throw new IOException("écriture impossible");
                }
                JSArray out = new JSArray();
                File[] kids = dir.listFiles();
                if (kids != null) for (File k : kids) {
                    if (!k.isFile() || k.getName().startsWith(".")) continue;
                    out.put(new JSObject().put("uri", Uri.fromFile(k).toString()).put("name", k.getName()).put("size", k.length()));
                }
                call.resolve(new JSObject().put("files", out));
            } catch (Exception ex) {
                if (dir != null && !new File(dir, ".complete").exists()) KartouchUnzip.deleteTree(dir);
                call.reject("Archive ZIP illisible : " + ex.getMessage());
            }
        });
    }

    @PluginMethod
    public void readBytes(PluginCall call) {
        String uriStr = call.getString("uri");
        long offset = call.getLong("offset", 0L);
        int length = Math.max(0, Math.min(call.getInt("length", 0), 4 * 1024 * 1024));
        if (uriStr == null) { call.reject("uri manquant"); return; }
        getBridge().execute(() -> {
            try (ParcelFileDescriptor pfd = getContext().getContentResolver().openFileDescriptor(Uri.parse(uriStr), "r")) {
                if (pfd == null) { call.reject("Fichier illisible"); return; }
                long size = pfd.getStatSize();
                String data = "";
                if (length > 0 && offset >= 0 && (size < 0 || offset < size)) {
                    try (FileInputStream in = new FileInputStream(pfd.getFileDescriptor())) {
                        FileChannel ch = in.getChannel();
                        int want = size >= 0 ? (int) Math.min(length, size - offset) : length;
                        ByteBuffer buf = ByteBuffer.allocate(want);
                        int total = 0;
                        while (total < want) {
                            int n = ch.read(buf, offset + total);
                            if (n <= 0) break;
                            total += n;
                        }
                        data = Base64.encodeToString(buf.array(), 0, total, Base64.NO_WRAP);
                    }
                }
                call.resolve(new JSObject().put("size", size).put("data", data));
            } catch (Exception e) {
                call.reject("Lecture impossible : " + e.getMessage());
            }
        });
    }

    /**
     * Kartouch Cloud : envoie un jeu (URI content://) au serveur de streaming, en flux direct
     * (un ISO de 4 Go ne passe pas par la mémoire ni par le pont JavaScript).
     * Progression : événement « cloudUpload » {sent, total}.
     */
    @PluginMethod
    public void cloudUpload(PluginCall call) {
        String uriStr = call.getString("uri"), target = call.getString("url");
        JSObject headers = call.getObject("headers", new JSObject());
        if (uriStr == null || target == null || !target.startsWith("https://")) { call.reject("Adresse du serveur cloud invalide (https:// obligatoire)"); return; }
        getBridge().execute(() -> {
            HttpURLConnection con = null;
            try (ParcelFileDescriptor pfd = getContext().getContentResolver().openFileDescriptor(Uri.parse(uriStr), "r")) {
                if (pfd == null) { call.reject("Fichier illisible"); return; }
                long size = pfd.getStatSize();
                con = (HttpURLConnection) new URL(target).openConnection();
                con.setRequestMethod("POST");
                con.setDoOutput(true);
                con.setConnectTimeout(15000);
                con.setReadTimeout(120000);
                con.setRequestProperty("Content-Type", "application/octet-stream");
                java.util.Iterator<String> keys = headers.keys();
                while (keys.hasNext()) { String k = keys.next(); con.setRequestProperty(k, headers.getString(k)); }
                if (size >= 0) con.setFixedLengthStreamingMode(size); else con.setChunkedStreamingMode(1 << 20);
                long sent = 0, lastNotify = 0;
                try (InputStream in = new FileInputStream(pfd.getFileDescriptor()); OutputStream out = con.getOutputStream()) {
                    byte[] buf = new byte[1 << 20];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        sent += n;
                        if (sent - lastNotify >= (8L << 20) || sent == size) {
                            lastNotify = sent;
                            notifyListeners("cloudUpload", new JSObject().put("sent", sent).put("total", size));
                        }
                    }
                }
                int code = con.getResponseCode();
                InputStream body = code >= 400 ? con.getErrorStream() : con.getInputStream();
                ByteArrayOutputStream res = new ByteArrayOutputStream();
                if (body != null) { byte[] b = new byte[8192]; int r; while ((r = body.read(b)) > 0) res.write(b, 0, r); body.close(); }
                call.resolve(new JSObject().put("status", code).put("body", res.toString("UTF-8")));
            } catch (Exception e) {
                call.reject("Envoi au cloud impossible : " + e.getMessage());
            } finally {
                if (con != null) con.disconnect();
            }
        });
    }

    // ---------- Émulateurs ----------

    /** Indique, pour chaque console, si un émulateur capable de lancer le jeu est installé. */
    @PluginMethod
    public void listEmulators(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        JSObject engines = new JSObject();
        for (String engine : new String[] { "ppsspp", "pcsx2", "duckstation", "dolphin", "azahar", "flycast", "vita3k", "cemu" }) {
            JSObject e = new JSObject().put("ok", false);
            for (Profile p : PROFILES) {
                if (p.engine.equals(engine) && isInstalled(pm, p.pkg)) { e.put("ok", true).put("label", p.label).put("package", p.pkg); break; }
            }
            if (!e.getBool("ok")) {
                ResolveInfo ri = discover(pm, engine, null);
                if (ri != null) e.put("ok", true).put("label", String.valueOf(ri.loadLabel(pm))).put("package", ri.activityInfo.packageName);
            }
            engines.put(engine, e);
        }
        // Consoles sans émulateur Android utilisable : toujours absentes.
        for (String engine : new String[] { "xemu", "xenia", "rpcs3" }) engines.put(engine, new JSObject().put("ok", false).put("unsupported", true));
        call.resolve(new JSObject().put("engines", engines));
    }

    /** Lance un jeu dans l'émulateur de la console. */
    @PluginMethod
    public void launch(PluginCall call) {
        String engine = call.getString("engine", "");
        String uriStr = call.getString("uri");
        if (uriStr == null) { call.reject("uri manquant"); return; }
        Uri game = Uri.parse(uriStr);
        // V147 — un jeu lu directement sur une clé USB (file://) ne peut pas être confié à un autre émulateur.
        if ("file".equals(game.getScheme())) { call.reject("USB_EXTERNAL", "Ce jeu est sur une clé USB : les émulateurs externes ne peuvent pas le lire. Copie-le dans l'appareil, ou joue à un jeu d'une console intégrée."); return; }
        PackageManager pm = getContext().getPackageManager();
        Activity act = getActivity();
        if (act == null) { call.reject("Activité Android indisponible"); return; }

        // 1. Profils connus
        for (Profile p : PROFILES) {
            if (!p.engine.equals(engine) || !isInstalled(pm, p.pkg)) continue;
            Intent i = buildIntent(p, game);
            if (i.resolveActivity(pm) == null) continue;
            try {
                act.startActivity(i);
                call.resolve(new JSObject().put("ok", true).put("label", p.label).put("method", "profile"));
                return;
            } catch (ActivityNotFoundException | SecurityException e) { /* on essaie la suite */ }
        }
        // 2. Découverte : app installée qui sait ouvrir ce fichier et dont le nom correspond
        ResolveInfo ri = discover(pm, engine, game);
        if (ri != null) {
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(game, mimeOf(game));
            i.setClassName(ri.activityInfo.packageName, ri.activityInfo.name);
            grant(i, game);
            try {
                act.startActivity(i);
                call.resolve(new JSObject().put("ok", true).put("label", String.valueOf(ri.loadLabel(pm))).put("method", "discovery"));
                return;
            } catch (ActivityNotFoundException | SecurityException e) { /* rien */ }
        }
        call.reject("Aucun émulateur Android trouvé pour " + engine, "NO_ENGINE");
    }

    // ---------- V129 : connexion Google / Facebook ----------
    // Google refuse les connexions dans une fenêtre intégrée à une appli : on ouvre le navigateur du téléphone,
    // puis Supabase renvoie vers com.kartouch.arcade://auth#access_token=… (filtre ajouté au manifeste par patch-android.js).
    private static final String AUTH_SCHEME = "com.kartouch.arcade";
    private static final String AUTH_HOST = "auth";

    private static boolean isAuthUri(Uri u) {
        // V143 — aussi com.kartouch.arcade://ami?code=… (code ami reçu par QR code)
        return u != null && AUTH_SCHEME.equals(u.getScheme()) && (AUTH_HOST.equals(u.getHost()) || "ami".equals(u.getHost()));
    }

    /** Ouvre l'adresse de connexion (uniquement le serveur Supabase de Kartouch, en https) dans le navigateur. */
    @PluginMethod
    public void openAuth(PluginCall call) {
        String url = call.getString("url", "");
        Uri u = Uri.parse(url);
        if (!"https".equals(u.getScheme()) || u.getHost() == null || !u.getHost().endsWith(".supabase.co") || !u.getPath().startsWith("/auth/v1/authorize")) {
            call.reject("Adresse de connexion refusée", "BAD_URL");
            return;
        }
        Intent i = new Intent(Intent.ACTION_VIEW, u);
        i.addCategory(Intent.CATEGORY_BROWSABLE);
        try {
            getActivity().startActivity(i);
            call.resolve(new JSObject().put("ok", true));
        } catch (ActivityNotFoundException e) {
            call.reject("Aucun navigateur sur ce téléphone", "NO_BROWSER");
        }
    }

    /** Si Kartouch a été (re)lancé par le lien de retour de connexion, le rend une seule fois. */
    @PluginMethod
    public void getLaunchAuthUrl(PluginCall call) {
        JSObject r = new JSObject();
        Intent i = getActivity().getIntent();
        Uri u = i != null ? i.getData() : null;
        if (isAuthUri(u)) {
            r.put("url", u.toString());
            i.setData(null);
        }
        call.resolve(r);
    }

    /** Kartouch déjà ouvert : le retour de connexion arrive ici. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        Uri u = intent != null ? intent.getData() : null;
        if (isAuthUri(u)) notifyListeners("authUrl", new JSObject().put("url", u.toString()), true);
    }

    /** Ouvre le Play Store sur la recherche de l'émulateur (aucun lien vers des sites tiers). */
    @PluginMethod
    public void openStore(PluginCall call) {
        String engine = call.getString("engine", "");
        String q = engine;
        for (int k = 0; k + 1 < STORE_QUERIES.length; k += 2) if (STORE_QUERIES[k].equals(engine)) q = STORE_QUERIES[k + 1];
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("market://search?q=" + Uri.encode(q) + "&c=apps"));
        try { getActivity().startActivity(i); }
        catch (ActivityNotFoundException e) { getActivity().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/search?q=" + Uri.encode(q) + "&c=apps"))); }
        call.resolve();
    }

    // ---------- Lecteur intégré (cœurs libretro inclus dans l'app) ----------

    private static final String[] KNOWN_CORES = {
        "ppsspp", "pcsx_rearmed", "swanstation", "mupen64plus_next_gles3", "melonds", "flycast",
        "mgba", "gambatte", "fceumm", "nestopia", "bsnes", "bsnes_hd_beta", "mesen-s", "armsx2", "dolphin",
        // V93 — nouvelles consoles
        "clownmdemu", "gearsystem", "mednafen_pce_fast", "mednafen_pce", "stella2014", "stella", "prosystem", "mednafen_ngp",
        "mednafen_wswan", "mednafen_vb", "yabause", "dosbox_pure", "puae", "vice_x64sc", "vice_x64"
    };

    // V119 — « Continue sur ton téléphone » : point de reprise et sauvegarde du lecteur intégré, lus et écrits
    // par l'interface pour les envoyer vers / recevoir depuis le compte Kartouch du joueur (jamais le jeu lui-même).
    private static String safeGameId(String s) { return s == null ? "game" : s.replaceAll("[^A-Za-z0-9_-]", "_"); }
    private File gameDataFile(String gameId, boolean state) {
        return state ? new File(new File(getContext().getFilesDir(), "states"), safeGameId(gameId) + ".resume")
                     : new File(new File(getContext().getFilesDir(), "saves"), safeGameId(gameId) + ".srm");
    }
    private static byte[] readAll(File f) throws IOException {
        if (!f.isFile() || f.length() > 16L * 1024 * 1024) return null;
        try (FileInputStream in = new FileInputStream(f)) { ByteArrayOutputStream out = new ByteArrayOutputStream(); byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) out.write(b, 0, n); return out.toByteArray(); }
    }

    @PluginMethod
    public void readGameData(PluginCall call) {
        String gameId = call.getString("gameId");
        if (gameId == null) { call.reject("gameId manquant"); return; }
        getBridge().execute(() -> {
            try {
                JSObject r = new JSObject();
                for (boolean st : new boolean[] { true, false }) {
                    File f = gameDataFile(gameId, st); byte[] b = readAll(f);
                    if (b != null && b.length > 0) { r.put(st ? "resume" : "srm", Base64.encodeToString(b, Base64.NO_WRAP)); r.put(st ? "resumeAt" : "srmAt", f.lastModified()); }
                }
                call.resolve(r);
            } catch (Exception e) { call.reject("Lecture impossible : " + e.getMessage()); }
        });
    }

    @PluginMethod
    public void writeGameData(PluginCall call) {
        String gameId = call.getString("gameId");
        if (gameId == null) { call.reject("gameId manquant"); return; }
        getBridge().execute(() -> {
            try {
                for (boolean st : new boolean[] { true, false }) {
                    String b64 = call.getString(st ? "resume" : "srm");
                    if (b64 == null) continue;
                    byte[] b = Base64.decode(b64, Base64.DEFAULT);
                    if (b.length == 0 || b.length > 16 * 1024 * 1024) continue;
                    File f = gameDataFile(gameId, st); f.getParentFile().mkdirs();
                    File tmp = new File(f.getPath() + ".part");
                    try (java.io.FileOutputStream out = new java.io.FileOutputStream(tmp)) { out.write(b); }
                    if (!tmp.renameTo(f)) { f.delete(); if (!tmp.renameTo(f)) throw new IOException("écriture refusée"); }
                }
                call.resolve(new JSObject().put("ok", true));
            } catch (Exception e) { call.reject("Écriture impossible : " + e.getMessage()); }
        });
    }

    /** Cœurs effectivement présents dans l'APK (selon ce que scripts/fetch-cores.js a téléchargé). */
    @PluginMethod
    public void listCores(PluginCall call) {
        File dir = new File(getContext().getApplicationInfo().nativeLibraryDir);
        JSObject cores = new JSObject();
        for (String c : KNOWN_CORES) cores.put(c, new File(dir, JarvisPlayerActivity.coreLibraryName(c)).exists());
        call.resolve(new JSObject().put("cores", cores));
    }

    /** Lance un jeu dans le lecteur intégré. files = [{uri, name}], mainIndex = fichier principal. */
    @PluginMethod
    public void play(PluginCall call) {
        String core = call.getString("core");
        JSArray files = call.getArray("files");
        if (core == null || files == null || files.length() == 0) { call.reject("Paramètres manquants"); return; }
        try {
            String[] uris = new String[files.length()], names = new String[files.length()];
            for (int k = 0; k < files.length(); k++) {
                org.json.JSONObject f = files.getJSONObject(k);
                uris[k] = f.getString("uri");
                names[k] = f.optString("name", "game");
            }
            Intent i = new Intent(getContext(), JarvisPlayerActivity.class);
            i.putExtra(JarvisPlayerActivity.EXTRA_CORE, core);
            i.putExtra(JarvisPlayerActivity.EXTRA_URIS, uris);
            i.putExtra(JarvisPlayerActivity.EXTRA_NAMES, names);
            i.putExtra(JarvisPlayerActivity.EXTRA_MAIN, call.getInt("mainIndex", 0).intValue());
            i.putExtra(JarvisPlayerActivity.EXTRA_GAME_ID, call.getString("gameId", "game"));
            i.putExtra(JarvisPlayerActivity.EXTRA_TITLE, call.getString("title", "Kartouch"));
            i.putExtra(JarvisPlayerActivity.EXTRA_RESUME, Boolean.TRUE.equals(call.getBoolean("resume", false)));
            getActivity().startActivity(i);
            call.resolve(new JSObject().put("ok", true));
        } catch (Exception e) {
            call.reject("Lancement impossible : " + e.getMessage());
        }
    }

    /** Fichiers BIOS déjà importés (pour l'assistant de configuration). */
    @PluginMethod
    public void listSystemFiles(PluginCall call) {
        File system = new File(getContext().getFilesDir(), "system");
        JSArray root = new JSArray(), ps2 = new JSArray();
        File[] a = system.listFiles();
        if (a != null) for (File f : a) if (f.isFile() && f.length() >= 256 * 1024) root.put(f.getName());
        File[] b = new File(system, "pcsx2/bios").listFiles();
        if (b != null) for (File f : b) if (f.isFile() && f.length() >= 256 * 1024) ps2.put(f.getName());
        call.resolve(new JSObject().put("system", root).put("ps2", ps2));
    }

    /** Copie des fichiers BIOS choisis par l'utilisateur dans le dossier système des cœurs. */
    @PluginMethod
    public void importBios(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        startActivityForResult(call, i, "onBiosPicked");
    }

    @ActivityCallback
    private void onBiosPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) { call.resolve(new JSObject().put("copied", 0)); return; }
        Intent data = result.getData();
        List<Uri> uris = new ArrayList<>();
        if (data.getClipData() != null) for (int k = 0; k < data.getClipData().getItemCount(); k++) uris.add(data.getClipData().getItemAt(k).getUri());
        else if (data.getData() != null) uris.add(data.getData());
        File system = new File(getContext().getFilesDir(), "system");
        File ps2 = new File(system, "pcsx2/bios");
        system.mkdirs(); ps2.mkdirs();
        int copied = 0;
        JSArray names = new JSArray();
        for (Uri u : uris) {
            String name = describe(u).optString("name", "bios.bin").replaceAll("[/\\\\]", "_");
            // Les BIOS PS2 vont dans pcsx2/bios, les autres à la racine du dossier système.
            // PS2 : SCPH à 5 chiffres (ex. SCPH-70012) ou nom contenant « ps2 ». PS1 : 4 chiffres (scph5501).
            String low = name.toLowerCase(Locale.ROOT);
            boolean isPs2 = low.matches(".*scph[-_]?\\d{5}.*") || low.contains("ps2");
            File dest = new File(isPs2 ? ps2 : system, name);
            try (java.io.InputStream in = getContext().getContentResolver().openInputStream(u); java.io.OutputStream out = new java.io.FileOutputStream(dest)) {
                if (in == null) continue;
                byte[] buf = new byte[1 << 16];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                copied++;
                names.put(name);
            } catch (Exception e) { /* fichier ignoré */ }
        }
        call.resolve(new JSObject().put("copied", copied).put("names", names));
    }

    // ---------- utilitaires ----------

    private Intent buildIntent(Profile p, Uri game) {
        Intent i;
        if (MODE_VIEW.equals(p.mode)) {
            i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(game, mimeOf(game));
        } else {
            i = new Intent(Intent.ACTION_MAIN);
            if (MODE_EXTRA_ARRAY.equals(p.mode)) i.putExtra(p.extraKey, new String[] { game.toString() });
            else i.putExtra(p.extraKey, game.toString());
        }
        i.setClassName(p.pkg, p.activity);
        grant(i, game);
        return i;
    }

    // L'émulateur reçoit une autorisation de lecture temporaire sur ce seul fichier.
    private void grant(Intent i, Uri game) {
        i.setClipData(ClipData.newRawUri("game", game));
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
    }

    private String mimeOf(Uri u) {
        String t = getContext().getContentResolver().getType(u);
        return t != null ? t : "application/octet-stream";
    }

    private ResolveInfo discover(PackageManager pm, String engine, Uri game) {
        Pattern label = LABELS.get(engine);
        if (label == null) return null;
        Intent probe = new Intent(Intent.ACTION_VIEW);
        if (game != null) probe.setDataAndType(game, mimeOf(game));
        else probe.setDataAndType(Uri.parse("content://com.jarvis.retroarcade.probe/game.iso"), "application/octet-stream");
        List<ResolveInfo> handlers = new ArrayList<>(pm.queryIntentActivities(probe, 0));
        if (game != null) {
            Intent any = new Intent(Intent.ACTION_VIEW);
            any.setDataAndType(game, "*/*");
            handlers.addAll(pm.queryIntentActivities(any, 0));
        }
        for (ResolveInfo ri : handlers) {
            String name = String.valueOf(ri.loadLabel(pm)).trim();
            String appName = String.valueOf(ri.activityInfo.applicationInfo.loadLabel(pm)).trim();
            if (label.matcher(name).find() || label.matcher(appName).find()) return ri;
        }
        return null;
    }

    private boolean isInstalled(PackageManager pm, String pkg) {
        try { pm.getPackageInfo(pkg, 0); return true; } catch (PackageManager.NameNotFoundException e) { return false; }
    }

    private void persist(Uri u, boolean tree) {
        try { getContext().getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); }
        catch (SecurityException e) { /* fournisseur sans autorisation persistante : valable pour cette session */ }
    }

    private JSObject describe(Uri u) {
        JSObject o = new JSObject().put("uri", u.toString());
        ContentResolver cr = getContext().getContentResolver();
        try (Cursor c = cr.query(u, new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                o.put("name", c.getString(0));
                o.put("size", c.isNull(1) ? 0 : c.getLong(1));
            }
        } catch (Exception e) { /* nom inconnu */ }
        if (!o.has("name")) o.put("name", String.valueOf(u.getLastPathSegment()));
        // Taille inconnue (certains gestionnaires de fichiers) : on la lit sur le fichier lui-même.
        if (o.optLong("size", 0) <= 0) {
            try (ParcelFileDescriptor p = cr.openFileDescriptor(u, "r")) { if (p != null && p.getStatSize() > 0) o.put("size", p.getStatSize()); }
            catch (Exception e) { /* taille inconnue */ }
        }
        return o;
    }
}
