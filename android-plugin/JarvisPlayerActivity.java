package com.jarvis.retroarcade;

import android.app.AlertDialog;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.system.ErrnoException;
import android.system.Os;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.GridLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.appcompat.app.AppCompatActivity;
import com.swordfish.libretrodroid.GLRetroView;
import com.swordfish.libretrodroid.GLRetroViewData;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Lecteur intégré Kartouch : fait tourner un cœur libretro (PPSSPP, PCSX ReARMed, Mupen64Plus,
 * melonDS, Flycast, mGBA…) directement dans l'app, via la bibliothèque LibretroDroid (GPL-3).
 *
 * Les jeux restent là où l'utilisateur les a mis : chaque fichier (URI content://) est ouvert,
 * puis exposé au cœur par un lien symbolique « /proc/self/fd/N » portant le vrai nom du fichier.
 * Un .cue retrouve ainsi ses .bin, et un ISO de 1,5 Go n'est jamais copié.
 */
public class JarvisPlayerActivity extends AppCompatActivity {
    public static final String EXTRA_CORE = "core";
    public static final String EXTRA_URIS = "uris";
    public static final String EXTRA_NAMES = "names";
    public static final String EXTRA_MAIN = "mainIndex";
    public static final String EXTRA_GAME_ID = "gameId";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_RESUME = "resume";

    private GLRetroView retroView;
    private final List<ParcelFileDescriptor> openFiles = new ArrayList<>();
    private File workDir, sramFile, stateFile, resumeFile;
    private View touchPad;
    private int speed = 1;

    // V111 — rembobinage (consoles légères) : une « photo » de la partie chaque seconde, les 10 dernières gardées.
    // L2 ou le menu ramène 5 s en arrière ; R2 = avance rapide. Sur N64/PS1/DS/PSP : désactivé (trop lourd, et
    // L2/R2 y sont des boutons de jeu).
    static final java.util.Set<String> REWIND_CORES = new java.util.HashSet<>(java.util.Arrays.asList(
        "mgba", "gambatte", "gearboy", "sameboy", "fceumm", "nestopia", "snes9x", "bsnes", "genesis_plus_gx", "picodrive",
        "smsplus", "mednafen_pce", "mednafen_pce_fast", "stella2014", "stella", "prosystem", "handy", "mednafen_ngp",
        "mednafen_wswan", "beetle_vb", "gpsp", "vba_next"));
    private final java.util.ArrayDeque<byte[]> rewindBuf = new java.util.ArrayDeque<>();
    private final android.os.Handler ticker = new android.os.Handler(android.os.Looper.getMainLooper());
    private boolean rewindOn;
    private final Runnable snap = new Runnable() {
        @Override public void run() {
            if (retroView == null || !rewindOn || isFinishing()) return;
            if (hasWindowFocus()) {
                try {
                    byte[] st = retroView.serializeState(true);
                    if (st != null && st.length > 0) { rewindBuf.addLast(st); while (rewindBuf.size() > 10) rewindBuf.removeFirst(); }
                } catch (Throwable t) { rewindOn = false; return; }
            }
            ticker.postDelayed(this, 1000);
        }
    };

    public static String coreLibraryName(String core) { return "lib" + core + "_libretro_android.so"; }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        JarvisLauncherPlugin.installCrashHook(getApplicationContext());
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemBars();

        String core = getIntent().getStringExtra(EXTRA_CORE);
        String[] uris = getIntent().getStringArrayExtra(EXTRA_URIS);
        String[] names = getIntent().getStringArrayExtra(EXTRA_NAMES);
        int mainIndex = getIntent().getIntExtra(EXTRA_MAIN, 0);
        String gameId = safe(getIntent().getStringExtra(EXTRA_GAME_ID));
        if (core == null || uris == null || names == null || uris.length != names.length || uris.length == 0) { fail("Paramètres de lancement invalides."); return; }

        File coreFile = new File(getApplicationInfo().nativeLibraryDir, coreLibraryName(core));
        if (!coreFile.exists()) { fail("Le cœur " + core + " n'est pas inclus dans cette version de l'app."); return; }

        File system = new File(getFilesDir(), "system");
        File saves = new File(getFilesDir(), "saves");
        File states = new File(getFilesDir(), "states");
        system.mkdirs(); saves.mkdirs(); states.mkdirs();
        copyAssetDirOnce("system", system);
        sramFile = new File(saves, gameId + ".srm");
        stateFile = new File(states, gameId + ".state");
        resumeFile = new File(states, gameId + ".resume");

        // Jeu + fichiers associés, exposés sous leur vrai nom.
        workDir = new File(getCacheDir(), "game");
        deleteRecursive(workDir);
        workDir.mkdirs();
        String mainPath = null;
        try {
            for (int i = 0; i < uris.length; i++) {
                File link = new File(workDir, safeFileName(names[i]));
                exposeFile(Uri.parse(uris[i]), link);
                if (i == mainIndex) mainPath = link.getAbsolutePath();
            }
        } catch (Exception e) { fail("Impossible d'ouvrir le jeu : " + e.getMessage()); return; }

        try {
            GLRetroViewData data = new GLRetroViewData(this);
            data.setCoreFilePath(coreFile.getAbsolutePath());
            data.setGameFilePath(mainPath);
            data.setSystemDirectory(system.getAbsolutePath());
            data.setSavesDirectory(saves.getAbsolutePath());
            byte[] sram = readFile(sramFile);
            if (sram != null) data.setSaveRAMState(sram);
            applyCoreVariables(data, core);

            FrameLayout root = new FrameLayout(this);
            root.setBackgroundColor(Color.BLACK);
            retroView = new GLRetroView(this, data);
            getLifecycle().addObserver(retroView);
            root.addView(retroView, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT, Gravity.CENTER));

            touchPad = buildTouchPad(isDsCore(core));
            root.addView(touchPad, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
            if (hasGamepad()) touchPad.setVisibility(View.GONE);

            TextView menu = pill("≡");
            menu.setOnClickListener(v -> showMenu());
            FrameLayout.LayoutParams mlp = new FrameLayout.LayoutParams(dp(44), dp(44), Gravity.TOP | Gravity.END);
            mlp.setMargins(0, dp(10), dp(10), 0);
            root.addView(menu, mlp);

            setContentView(root);
            hideSystemBars();
            rewindOn = REWIND_CORES.contains(core);
            if (rewindOn) {
                ticker.postDelayed(snap, 2000);
                if (hasGamepad()) toast("Manette : L2 = rembobiner, R2 = avance rapide");
            }
        } catch (Throwable t) {
            // Le lecteur n'a pas pu démarrer (cœur, OpenGL…) : on l'explique au lieu de fermer l'appli.
            new AlertDialog.Builder(this)
                .setTitle("Le lecteur n'a pas pu démarrer")
                .setMessage(core + " : " + t + "\n\nFais une capture de cet écran pour l'envoyer.")
                .setCancelable(false)
                .setPositiveButton("Retour", (d, w) -> finish())
                .show();
            return;
        }
        if (getIntent().getBooleanExtra(EXTRA_RESUME, false) && resumeFile.exists()) tryResume(0);
    }

    // « Continuer » : le cœur doit avoir fini de charger le jeu avant d'accepter un état ; on réessaie
    // pendant quelques secondes.
    private void tryResume(int attempt) {
        if (attempt > 8 || retroView == null) { if (attempt > 8) toast("Point de reprise illisible : nouvelle partie"); return; }
        retroView.postDelayed(() -> {
            byte[] b = readFile(resumeFile);
            boolean ok = false;
            try { ok = b != null && retroView.unserializeState(b, true); } catch (Exception e) { ok = false; }
            if (ok) toast("Partie reprise"); else tryResume(attempt + 1);
        }, attempt == 0 ? 1500 : 1000);
    }

    // Point de reprise enregistré à chaque sortie (bouton Quitter, retour à l'accueil, appel entrant…).
    private void saveResume() {
        if (retroView == null || resumeFile == null) return;
        try { byte[] b = retroView.serializeState(true); if (b != null && b.length > 0) writeFile(resumeFile, b); } catch (Exception e) { /* cœur sans états */ }
    }

    // ---------- fichiers ----------

    private void exposeFile(Uri uri, File link) throws IOException {
        ParcelFileDescriptor pfd = getContentResolver().openFileDescriptor(uri, "r");
        if (pfd == null) throw new IOException("fichier illisible");
        openFiles.add(pfd);
        link.delete();
        try {
            Os.symlink("/proc/self/fd/" + pfd.getFd(), link.getAbsolutePath());
        } catch (ErrnoException e) {
            // Rare : système refusant le lien. On copie alors le fichier (lent pour un gros jeu).
            try (InputStream in = new FileInputStream(pfd.getFileDescriptor()); OutputStream out = new FileOutputStream(link)) { pipe(in, out); }
        }
    }

    // Copie une fois les fichiers système fournis avec l'app (ex. polices PPSSPP), jamais de BIOS.
    private void copyAssetDirOnce(String assetDir, File dest) {
        File marker = new File(dest, ".jarvis-assets-v1");
        if (marker.exists()) return;
        try { copyAssets(getAssets(), assetDir, dest); marker.createNewFile(); } catch (IOException e) { /* pas d'assets système */ }
    }

    private void copyAssets(AssetManager am, String path, File dest) throws IOException {
        String[] children = am.list(path);
        if (children == null || children.length == 0) {
            try (InputStream in = am.open(path); OutputStream out = new FileOutputStream(dest)) { pipe(in, out); }
            return;
        }
        dest.mkdirs();
        for (String c : children) copyAssets(am, path + "/" + c, new File(dest, c));
    }

    // ---------- sauvegardes ----------

    @Override
    protected void onPause() {
        saveSram();
        saveResume();
        super.onPause();
    }

    private void saveSram() {
        if (retroView == null || sramFile == null) return;
        try { byte[] b = retroView.serializeSRAM(true); if (b != null && b.length > 0) writeFile(sramFile, b); } catch (Exception e) { /* cœur sans SRAM */ }
    }

    private void quickSave() {
        try { writeFile(stateFile, retroView.serializeState(true)); toast("État sauvegardé"); }
        catch (Exception e) { toast("Sauvegarde impossible : " + e.getMessage()); }
    }

    private void quickLoad() {
        byte[] b = readFile(stateFile);
        if (b == null) { toast("Aucune sauvegarde rapide"); return; }
        boolean ok = retroView.unserializeState(b, true);
        toast(ok ? "État chargé" : "Chargement impossible");
    }

    private void toggleSpeed() {
        speed = speed == 1 ? 2 : 1;
        retroView.setFrameSpeed(speed);
        toast(speed == 1 ? "Vitesse normale" : "Avance rapide ×2");
    }

    private void rewind() {
        if (!rewindOn) { toast("Rembobinage indisponible pour cette console"); return; }
        if (rewindBuf.size() < 2) { toast("Rien à rembobiner pour l'instant"); return; }
        int back = Math.min(5, rewindBuf.size() - 1);
        for (int i = 0; i < back; i++) rewindBuf.pollLast();
        byte[] st = rewindBuf.peekLast();
        boolean ok = st != null && retroView.unserializeState(st, true);
        toast(ok ? "⏪ " + back + " s en arrière" : "Rembobinage impossible");
    }

    private void showMenu() {
        final java.util.List<String> items = new java.util.ArrayList<>();
        final java.util.List<Runnable> actions = new java.util.ArrayList<>();
        if (rewindOn) { items.add("⏪ Rembobiner 5 s"); actions.add(this::rewind); }
        items.add("Sauvegarde rapide"); actions.add(this::quickSave);
        items.add("Chargement rapide"); actions.add(this::quickLoad);
        items.add(speed == 1 ? "⏩ Avance rapide ×2" : "Vitesse normale"); actions.add(this::toggleSpeed);
        items.add("Afficher / masquer les touches");
        actions.add(() -> touchPad.setVisibility(touchPad.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE));
        items.add("Quitter le jeu"); actions.add(() -> { saveSram(); saveResume(); finish(); });
        new AlertDialog.Builder(this)
            .setTitle(getIntent().getStringExtra(EXTRA_TITLE))
            .setItems(items.toArray(new String[0]), (d, which) -> actions.get(which).run())
            .show();
    }

    @Override
    protected void onDestroy() {
        ticker.removeCallbacksAndMessages(null);
        rewindBuf.clear();
        super.onDestroy();
        for (ParcelFileDescriptor p : openFiles) { try { p.close(); } catch (IOException e) { } }
        openFiles.clear();
        if (workDir != null) deleteRecursive(workDir);
    }

    // ---------- manette physique ----------

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int code = event.getKeyCode();
        if (code == KeyEvent.KEYCODE_BACK && event.getAction() == KeyEvent.ACTION_UP) { showMenu(); return true; }
        if (retroView != null && rewindOn && (code == KeyEvent.KEYCODE_BUTTON_L2 || code == KeyEvent.KEYCODE_BUTTON_R2)) {
            if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
                if (code == KeyEvent.KEYCODE_BUTTON_L2) rewind(); else toggleSpeed();
            }
            return true;
        }
        if (retroView != null && isGamepadKey(code)) {
            if (touchPad != null && touchPad.getVisibility() == View.VISIBLE) touchPad.setVisibility(View.GONE);
            retroView.sendKeyEvent(event.getAction(), code, 0);
            return true;
        }
        return super.dispatchKeyEvent(event);
    }

    @Override
    public boolean onGenericMotionEvent(MotionEvent e) {
        if (retroView != null && (e.getSource() & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK) {
            retroView.sendMotionEvent(GLRetroView.MOTION_SOURCE_DPAD, e.getAxisValue(MotionEvent.AXIS_HAT_X), e.getAxisValue(MotionEvent.AXIS_HAT_Y), 0);
            retroView.sendMotionEvent(GLRetroView.MOTION_SOURCE_ANALOG_LEFT, e.getAxisValue(MotionEvent.AXIS_X), e.getAxisValue(MotionEvent.AXIS_Y), 0);
            retroView.sendMotionEvent(GLRetroView.MOTION_SOURCE_ANALOG_RIGHT, e.getAxisValue(MotionEvent.AXIS_Z), e.getAxisValue(MotionEvent.AXIS_RZ), 0);
            return true;
        }
        return super.onGenericMotionEvent(e);
    }

    private static boolean isGamepadKey(int code) {
        return KeyEvent.isGamepadButton(code) || code == KeyEvent.KEYCODE_DPAD_UP || code == KeyEvent.KEYCODE_DPAD_DOWN
            || code == KeyEvent.KEYCODE_DPAD_LEFT || code == KeyEvent.KEYCODE_DPAD_RIGHT;
    }

    private boolean hasGamepad() {
        for (int id : InputDevice.getDeviceIds()) {
            InputDevice d = InputDevice.getDevice(id);
            if (d != null && !d.isVirtual() && (d.getSources() & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD) return true;
        }
        return false;
    }

    // ---------- commandes tactiles ----------

    /**
     * V89 — réglages des cœurs. DS : melonDS attend par défaut une SOURIS ; avec « Touch », le doigt pilote le stylet
     * (sinon l'écran du bas ne réagit pas : bug vu sur tablette). Même réglage que Lemuroid (même moteur LibretroDroid).
     * Fait par réflexion : si l'API de LibretroDroid change, le jeu se lance quand même (sans ce réglage).
     */
    static String[][] coreVariables(String core) {
        if (isDsCore(core)) return new String[][] {
            { "melonds_touch_mode", "Touch" },
            { "desmume_pointer_type", "touch" },
        };
        return new String[0][];
    }

    private static void applyCoreVariables(GLRetroViewData data, String core) {
        String[][] vars = coreVariables(core);
        if (vars.length == 0) return;
        try {
            Class<?> vc = Class.forName("com.swordfish.libretrodroid.Variable");
            Object arr = java.lang.reflect.Array.newInstance(vc, vars.length);
            for (int i = 0; i < vars.length; i++) java.lang.reflect.Array.set(arr, i, newVariable(vc, vars[i][0], vars[i][1]));
            data.getClass().getMethod("setVariables", arr.getClass()).invoke(data, arr);
        } catch (Throwable t) { /* réglage non appliqué : le jeu se lance quand même */ }
    }

    private static Object newVariable(Class<?> vc, String key, String value) throws Exception {
        try { return vc.getConstructor(String.class, String.class, String.class).newInstance(key, value, null); } catch (NoSuchMethodException e) { /* suite */ }
        try { return vc.getConstructor(String.class, String.class).newInstance(key, value); } catch (NoSuchMethodException e) { /* suite */ }
        Object v = vc.getConstructor().newInstance();
        try { vc.getMethod("setKey", String.class).invoke(v, key); vc.getMethod("setValue", String.class).invoke(v, value); }
        catch (NoSuchMethodException e) { java.lang.reflect.Field k = vc.getDeclaredField("key"), w = vc.getDeclaredField("value"); k.setAccessible(true); w.setAccessible(true); k.set(v, key); w.set(v, value); }
        return v;
    }

    /** DS : l'écran du bas est tactile (le doigt pilote le stylet) ; aucune touche ne doit le recouvrir. */
    static boolean isDsCore(String core) { return core != null && (core.startsWith("melonds") || core.startsWith("desmume")); }

    private View buildTouchPad(boolean ds) {
        FrameLayout pad = new FrameLayout(this);

        GridLayout dpad = new GridLayout(this);
        dpad.setColumnCount(3); dpad.setRowCount(3);
        int[][] dirs = { {0, 1, KeyEvent.KEYCODE_DPAD_UP}, {1, 0, KeyEvent.KEYCODE_DPAD_LEFT}, {1, 2, KeyEvent.KEYCODE_DPAD_RIGHT}, {2, 1, KeyEvent.KEYCODE_DPAD_DOWN} };
        String[] arrows = { "▲", "◀", "▶", "▼" };
        for (int k = 0; k < dirs.length; k++) {
            GridLayout.LayoutParams lp = new GridLayout.LayoutParams(GridLayout.spec(dirs[k][0]), GridLayout.spec(dirs[k][1]));
            lp.width = dp(58); lp.height = dp(58);
            dpad.addView(button(arrows[k], dirs[k][2]), lp);
        }
        FrameLayout.LayoutParams dl = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.START);
        dl.setMargins(dp(18), 0, 0, dp(18));
        pad.addView(dpad, dl);

        GridLayout face = new GridLayout(this);
        face.setColumnCount(3); face.setRowCount(3);
        int[][] btn = { {0, 1, KeyEvent.KEYCODE_BUTTON_X}, {1, 0, KeyEvent.KEYCODE_BUTTON_Y}, {1, 2, KeyEvent.KEYCODE_BUTTON_A}, {2, 1, KeyEvent.KEYCODE_BUTTON_B} };
        String[] labels = { "X", "Y", "A", "B" };
        for (int k = 0; k < btn.length; k++) {
            GridLayout.LayoutParams lp = new GridLayout.LayoutParams(GridLayout.spec(btn[k][0]), GridLayout.spec(btn[k][1]));
            lp.width = dp(58); lp.height = dp(58);
            face.addView(button(labels[k], btn[k][2]), lp);
        }
        FrameLayout.LayoutParams fl = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.END);
        fl.setMargins(0, 0, dp(18), dp(18));
        pad.addView(face, fl);

        LinearLayout shoulders = new LinearLayout(this);
        shoulders.addView(button("L", KeyEvent.KEYCODE_BUTTON_L1), new LinearLayout.LayoutParams(dp(72), dp(44)));
        View spacer = new View(this);
        shoulders.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1f));
        shoulders.addView(button("R", KeyEvent.KEYCODE_BUTTON_R1), new LinearLayout.LayoutParams(dp(72), dp(44)));
        FrameLayout.LayoutParams sl = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.TOP);
        sl.setMargins(dp(18), dp(10), dp(70), 0);
        pad.addView(shoulders, sl);

        if (ds) {
            // V87 — DS : SELECT et START passent en haut, sur les côtés. En bas au centre, ils recouvraient
            // l'écran tactile de la DS et « mangeaient » les touchers (bug vu sur téléphone).
            FrameLayout.LayoutParams sel = new FrameLayout.LayoutParams(dp(84), dp(36), Gravity.TOP | Gravity.START);
            sel.setMargins(dp(18), dp(62), 0, 0);
            pad.addView(button("SELECT", KeyEvent.KEYCODE_BUTTON_SELECT), sel);
            FrameLayout.LayoutParams st = new FrameLayout.LayoutParams(dp(84), dp(36), Gravity.TOP | Gravity.END);
            st.setMargins(0, dp(62), dp(18), 0);
            pad.addView(button("START", KeyEvent.KEYCODE_BUTTON_START), st);
            return pad;
        }
        LinearLayout middle = new LinearLayout(this);
        middle.addView(button("SELECT", KeyEvent.KEYCODE_BUTTON_SELECT), new LinearLayout.LayoutParams(dp(84), dp(36)));
        View gap = new View(this);
        middle.addView(gap, new LinearLayout.LayoutParams(dp(16), 1));
        middle.addView(button("START", KeyEvent.KEYCODE_BUTTON_START), new LinearLayout.LayoutParams(dp(84), dp(36)));
        FrameLayout.LayoutParams ml = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        ml.setMargins(0, 0, 0, dp(14));
        pad.addView(middle, ml);
        return pad;
    }

    private TextView button(String label, int keyCode) {
        TextView b = pill(label);
        b.setOnTouchListener((v, ev) -> {
            int a = ev.getActionMasked();
            if (a == MotionEvent.ACTION_DOWN) { retroView.sendKeyEvent(KeyEvent.ACTION_DOWN, keyCode, 0); v.setAlpha(1f); }
            else if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) { retroView.sendKeyEvent(KeyEvent.ACTION_UP, keyCode, 0); v.setAlpha(0.55f); }
            return true;
        });
        return b;
    }

    private TextView pill(String label) {
        TextView t = new TextView(this);
        t.setText(label);
        t.setTextColor(Color.WHITE);
        t.setGravity(Gravity.CENTER);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, label.length() > 2 ? 11 : 18);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0x6600D2FF);
        bg.setStroke(dp(1), 0xCC42E8FF);
        bg.setCornerRadius(dp(29));
        t.setBackground(bg);
        t.setAlpha(0.55f);
        return t;
    }

    // ---------- utilitaires ----------

    private void hideSystemBars() {
        // V86 — getDecorView() crée la fenêtre si besoin : sans ça, getInsetsController() plantait au démarrage
        // (NullPointerException vue sur un vrai téléphone). Jamais bloquant : au pire, les barres restent visibles.
        try {
            View decor = getWindow().getDecorView();
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                WindowInsetsController c = decor.getWindowInsetsController();
                if (c == null) c = getWindow().getInsetsController();
                if (c != null) {
                    c.hide(WindowInsets.Type.systemBars());
                    c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                }
            } else {
                decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            }
        } catch (Throwable t) { /* barres système visibles : pas grave */ }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_SHORT).show(); }
    private void fail(String msg) { toast(msg); finish(); }
    private static String safe(String s) { return s == null ? "game" : s.replaceAll("[^A-Za-z0-9_-]", "_"); }
    private static String safeFileName(String s) { String t = s == null ? "game" : s.replaceAll("[/\\\\\\x00]", "_"); return t.isEmpty() ? "game" : t; }

    private static void pipe(InputStream in, OutputStream out) throws IOException {
        byte[] buf = new byte[1 << 20];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
    }

    private static byte[] readFile(File f) {
        if (f == null || !f.exists()) return null;
        try (InputStream in = new FileInputStream(f)) {
            byte[] b = new byte[(int) f.length()];
            int off = 0, n;
            while (off < b.length && (n = in.read(b, off, b.length - off)) > 0) off += n;
            return b;
        } catch (IOException e) { return null; }
    }

    private static void writeFile(File f, byte[] data) throws IOException {
        File tmp = new File(f.getPath() + ".tmp");
        try (OutputStream out = new FileOutputStream(tmp)) { out.write(data); }
        if (!tmp.renameTo(f)) throw new IOException("écriture impossible");
    }

    // Attention : les liens vers /proc/self/fd/N d'une session précédente sont « cassés » ;
    // exists() renvoie faux pour eux, il faut donc les supprimer sans tester leur existence.
    private static void deleteRecursive(File f) {
        if (f == null) return;
        File[] kids = f.listFiles(); // null pour un fichier ou un lien cassé
        if (kids != null) for (File k : kids) deleteRecursive(k);
        f.delete();
    }
}
