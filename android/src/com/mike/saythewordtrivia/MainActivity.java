package com.mike.saythewordtrivia;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.provider.MediaStore;
import java.io.File;
import java.io.FileOutputStream;
import android.app.Activity;
import android.app.UiModeManager;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.SearchEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Thin offline WebView wrapper around the bundled single-file game (assets/index.html). */
public class MainActivity extends Activity {
    private WebView web;
    private NetBridge net;
    /** True while the page shows the Record voices screen (set from JS through AndroidMic.setRecordScreen). */
    private volatile boolean recScreen = false;
    private PermissionRequest pendingMic;
    private static final int REQ_MIC = 41;
    /* vc27: <input type=file> (Players & Photos -> Upload Photo) needs a file chooser; the wrapper had none, so the tap did nothing */
    private ValueCallback<Uri[]> fileCb;
    private static final int REQ_FILE = 42;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        /* vc27: TVs stay locked to landscape exactly as before (manifest sensorLandscape); phones and tablets rotate freely */
        if (!isTv()) setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_USER);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_FULLSCREEN
                | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(2, 3, 12));
        web.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient() {
            /* getUserMedia({audio}) from the Record voices screen: grant audio capture, asking for RECORD_AUDIO first if needed. */
            @Override public void onPermissionRequest(final PermissionRequest req) {
                runOnUiThread(new Runnable() { @Override public void run() {
                    boolean audio = false;
                    for (String r : req.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) audio = true;
                    if (!audio) { req.deny(); return; }
                    if (hasMicPermission()) { req.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE }); return; }
                    pendingMic = req;
                    if (Build.VERSION.SDK_INT >= 23) requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, REQ_MIC);
                    else req.deny();
                } });
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest req) { if (pendingMic == req) pendingMic = null; }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                if (!openPicker()) {
                    fileCb.onReceiveValue(null); fileCb = null;
                    web.evaluateJavascript("window.__xmasNoPicker&&window.__xmasNoPicker();", null);
                }
                return true;
            }
        });
        web.addJavascriptInterface(new MicBridge(), "AndroidMic");
        net = new NetBridge(this, web);
        web.addJavascriptInterface(net, "AndroidNet");
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        setContentView(web);
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true); // test builds only
        web.loadUrl("file:///android_asset/index.html");
        web.requestFocus();
        Immersive.apply(this);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) { Immersive.apply(this); web.requestFocus(); }
    }

    /** Gallery (Android 13+ system photo picker: no storage permission needed; older: GET_CONTENT image/*), plus the camera
     *  as an extra choice when the device has one (ACTION_IMAGE_CAPTURE thumbnail; no CAMERA permission is declared, so none is needed). */
    private boolean openPicker() {
        Intent cam = null;
        if (getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
            cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            if (cam.resolveActivity(getPackageManager()) == null) cam = null;   /* needs the <queries> entry in the manifest */
        }
        java.util.List<Intent> tries = new java.util.ArrayList<Intent>();
        if (Build.VERSION.SDK_INT >= 33) tries.add(new Intent(MediaStore.ACTION_PICK_IMAGES));
        Intent gc = new Intent(Intent.ACTION_GET_CONTENT); gc.addCategory(Intent.CATEGORY_OPENABLE); gc.setType("image/*"); tries.add(gc);
        tries.add(new Intent(Intent.ACTION_PICK, MediaStore.Images.Media.EXTERNAL_CONTENT_URI));
        for (Intent g : tries) {
            if (g.resolveActivity(getPackageManager()) == null) continue;   /* a chooser never throws, so check first */
            Intent go = g;
            if (cam != null) { go = Intent.createChooser(g, "Choose a photo"); go.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] { cam }); }
            try { startActivityForResult(go, REQ_FILE); return true; }
            catch (ActivityNotFoundException e) { /* try the next one */ }
            catch (SecurityException e) { /* try the next one */ }
        }
        if (cam != null) { try { startActivityForResult(cam, REQ_FILE); return true; } catch (Exception e) {} }
        return false;   /* TV boxes: no picker app at all */
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_FILE) return;
        Uri[] out = null;
        if (res == RESULT_OK && data != null) {
            if (data.getData() != null) out = new Uri[] { data.getData() };
            else if (data.getClipData() != null && data.getClipData().getItemCount() > 0) { ClipData.Item it = data.getClipData().getItemAt(0); if (it.getUri() != null) out = new Uri[] { it.getUri() }; }
            else if (data.getExtras() != null && data.getExtras().get("data") instanceof Bitmap) {   /* camera thumbnail */
                try {
                    File f = new File(getCacheDir(), "camera_photo.jpg");
                    FileOutputStream os = new FileOutputStream(f);
                    ((Bitmap) data.getExtras().get("data")).compress(Bitmap.CompressFormat.JPEG, 92, os); os.close();
                    out = new Uri[] { Uri.fromFile(f) };
                } catch (Exception e) { out = null; }
            }
        }
        if (fileCb != null) { fileCb.onReceiveValue(out); fileCb = null; }
    }

    /** Android TV / Google TV (leanback or TV UI mode), Fire TV, or any device without a touchscreen = TV. */
    private boolean isTv() {
        PackageManager pm = getPackageManager();
        UiModeManager um = (UiModeManager) getSystemService(UI_MODE_SERVICE);
        if (um != null && um.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION) return true;
        if (pm.hasSystemFeature(PackageManager.FEATURE_LEANBACK) || pm.hasSystemFeature("android.software.leanback_only")) return true;
        if (pm.hasSystemFeature("amazon.hardware.fire_tv")) return true;
        return !pm.hasSystemFeature(PackageManager.FEATURE_TOUCHSCREEN);
    }

    private boolean hasMicPermission() {
        return Build.VERSION.SDK_INT < 23 || checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        if (code != REQ_MIC || pendingMic == null) return;
        PermissionRequest r = pendingMic; pendingMic = null;
        if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) r.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
        else r.deny();
    }

    /** JS bridge: mic hardware check and the Record-screen flag. */
    final class MicBridge {
        @JavascriptInterface public boolean has() { return getPackageManager().hasSystemFeature(PackageManager.FEATURE_MICROPHONE); }
        @JavascriptInterface public void setRecordScreen(boolean on) { recScreen = on; }
    }

    /** Remote Assistant / Search / Mode buttons: hold-to-record, but only on the Record voices screen. */
    private static boolean isRecKey(int code) {
        return code == KeyEvent.KEYCODE_ASSIST || code == KeyEvent.KEYCODE_VOICE_ASSIST || code == KeyEvent.KEYCODE_SEARCH || code == KeyEvent.KEYCODE_BUTTON_MODE;
    }

    /** Diagnostic for the Record screen: 'Last button heard: <name> (code N, down/up/long)'. */
    private void reportKey(KeyEvent e) {
        if (web == null) return;
        String name = KeyEvent.keyCodeToString(e.getKeyCode()).replaceAll("[^A-Za-z0-9_]", "");
        String act = e.getAction() == KeyEvent.ACTION_DOWN ? (e.isLongPress() ? "long" : e.getRepeatCount() > 0 ? "repeat" : "down") : e.getAction() == KeyEvent.ACTION_UP ? "up" : "multiple";
        web.evaluateJavascript("window.STWOB&&STWOB.VoiceUI.keyHeard('" + name + "'," + e.getKeyCode() + ",'" + act + "');", null);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int code = e.getKeyCode();
        reportKey(e);
        if (isRecKey(code)) {
            if (!recScreen) return super.dispatchKeyEvent(e);   /* not consumed: Assistant / search behave normally elsewhere */
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) web.evaluateJavascript("window.STWOB&&STWOB.VoiceUI.recStart();", null);
            else if (e.getAction() == KeyEvent.ACTION_UP) web.evaluateJavascript("window.STWOB&&STWOB.VoiceUI.recStop();", null);
            return true;
        }
        if (code == KeyEvent.KEYCODE_BACK || code == KeyEvent.KEYCODE_BUTTON_B || code == KeyEvent.KEYCODE_ESCAPE) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) Bridge.back(this, web);
            return true;
        }
        if (code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER || code == KeyEvent.KEYCODE_NUMPAD_ENTER
                || code == KeyEvent.KEYCODE_BUTTON_A || code == KeyEvent.KEYCODE_BUTTON_SELECT) {
            /* One activation per physical press: fire on the first ACTION_DOWN (instant), ignore auto-repeats and
               the ACTION_UP. Consumed here so the WebView's own DPAD_CENTER handling can never swallow or double it. */
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) {
                if (!web.hasFocus()) web.requestFocus();
                web.evaluateJavascript("window.App&&App.activateFocused();", null);
            }
            return true;
        }
        if (code == KeyEvent.KEYCODE_MENU) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) web.evaluateJavascript("window.STWOB&&STWOB.Game.pause();", null);
            return true;
        }
        if (code >= KeyEvent.KEYCODE_DPAD_UP && code <= KeyEvent.KEYCODE_DPAD_RIGHT && !web.hasFocus()) web.requestFocus();
        return super.dispatchKeyEvent(e);
    }

    @Override
    public boolean onKeyDown(int code, KeyEvent e) {
        if (recScreen && isRecKey(code)) { e.startTracking(); if (e.getRepeatCount() == 0) web.evaluateJavascript("window.STWOB&&STWOB.VoiceUI.recStart();", null); return true; }
        return super.onKeyDown(code, e);
    }

    @Override
    public boolean onKeyUp(int code, KeyEvent e) {
        if (recScreen && isRecKey(code)) { web.evaluateJavascript("window.STWOB&&STWOB.VoiceUI.recStop();", null); return true; }
        return super.onKeyUp(code, e);
    }

    @Override
    public boolean onKeyLongPress(int code, KeyEvent e) {
        if (recScreen && isRecKey(code)) { reportKey(e); return true; }   /* keep the long press from opening the Assistant */
        return super.onKeyLongPress(code, e);
    }

    @Override
    public boolean onSearchRequested() { return recScreen || super.onSearchRequested(); }

    @Override
    public boolean onSearchRequested(SearchEvent ev) { return recScreen || super.onSearchRequested(ev); }

    @Override
    public void onBackPressed() { Bridge.back(this, web); } /* fallback; normally consumed in dispatchKeyEvent */

    @Override
    protected void onPause() {
        if (web != null) web.evaluateJavascript("window.STWOB&&STWOB.Game.pause();", null);
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        Immersive.apply(this);
    }

    @Override
    protected void onDestroy() {
        if (net != null) { net.shutdown(); net = null; }
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    /** Static helpers for the page bridge. */
    static final class Bridge {
        private Bridge() {}
        static void back(final Activity a, WebView web) {
            web.evaluateJavascript("(window.App&&App.onBack())?'1':'0'", new ValueCallback<String>() {
                @Override public void onReceiveValue(String v) {
                    if (v == null || !v.contains("1")) a.finish();
                }
            });
        }
    }

    /** Static helpers for fullscreen / immersive mode. */
    static final class Immersive {
        private Immersive() {}
        @SuppressWarnings("deprecation")
        static void apply(Activity a) {
            View d = a.getWindow().getDecorView();
            d.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
            if (Build.VERSION.SDK_INT >= 28) {
                a.getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            }
        }
    }
}
