import fs from 'node:fs';
import path from 'node:path';

const projectRoot = process.cwd();
const androidRoot = path.join(projectRoot, 'android');
const manifestPath = path.join(androidRoot, 'app', 'src', 'main', 'AndroidManifest.xml');
const javaRoot = path.join(androidRoot, 'app', 'src', 'main', 'java');

const REQUIRED_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
];

function ensureManifestPermissions() {
  if (!fs.existsSync(manifestPath)) {
    console.warn(`[configure-android] AndroidManifest.xml not found at ${manifestPath}, skipping.`);
    return;
  }

  let manifest = fs.readFileSync(manifestPath, 'utf8');
  const missing = REQUIRED_PERMISSIONS.filter(
    (perm) => !manifest.includes(`android:name="${perm}"`)
  );

  if (missing.length === 0) {
    console.log('[configure-android] All required Android permissions already present.');
    return;
  }

  const lines = missing.map((perm) => `    <uses-permission android:name="${perm}" />`).join('\n');
  if (manifest.includes('<application')) {
    manifest = manifest.replace(
      /(\s*<application\b)/,
      `\n${lines}\n$1`
    );
  } else {
    manifest = manifest.replace(
      '</manifest>',
      `${lines}\n</manifest>`
    );
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log(`[configure-android] Added permissions: ${missing.join(', ')}`);
}

function findMainActivity(dir) {
  if (!fs.existsSync(dir)) return null;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivity(fullPath);
      if (found) return found;
    } else if (entry.name === 'MainActivity.java' || entry.name === 'MainActivity.kt') {
      return fullPath;
    }
  }
  return null;
}

function patchJavaMainActivity(filePath) {
  const original = fs.readFileSync(filePath, 'utf8');
  if (original.includes('SHRZU_MIC_PERMISSION_CONFIGURED')) {
    console.log('[configure-android] MainActivity.java already configured.');
    return;
  }

  const packageMatch = original.match(/^\s*package\s+([\w.]+)\s*;/m);
  const packageName = packageMatch ? packageMatch[1] : 'com.shrzu.assistant';

  const patched = `package ${packageName};

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

// SHRZU_MIC_PERMISSION_CONFIGURED
public class MainActivity extends BridgeActivity {
    private static final int REQUEST_AUDIO_PERMISSION_CODE = 1001;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        ensureAudioPermission();
        configureWebViewPermissions();
    }

    private void ensureAudioPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[] {
                        Manifest.permission.RECORD_AUDIO,
                        Manifest.permission.MODIFY_AUDIO_SETTINGS
                    },
                    REQUEST_AUDIO_PERMISSION_CODE
                );
            }
        }
    }

    private void configureWebViewPermissions() {
        if (this.bridge == null) return;
        WebView webView = this.bridge.getWebView();
        if (webView == null) return;

        webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
        final com.getcapacitor.Bridge currentBridge = this.bridge;
        webView.setWebChromeClient(new BridgeWebChromeClient(currentBridge) {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                if (currentBridge.isTrustedOrigin(request.getOrigin())
                    && ContextCompat.checkSelfPermission(
                        MainActivity.this,
                        Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED) {
                    runOnUiThread(() -> request.grant(request.getResources()));
                } else {
                    super.onPermissionRequest(request);
                }
            }
        });
    }
}
`;

  fs.writeFileSync(filePath, patched, 'utf8');
  console.log(`[configure-android] Patched ${filePath} for WebView & runtime mic permissions.`);
}

function patchKotlinMainActivity(filePath) {
  const original = fs.readFileSync(filePath, 'utf8');
  if (original.includes('SHRZU_MIC_PERMISSION_CONFIGURED')) {
    console.log('[configure-android] MainActivity.kt already configured.');
    return;
  }

  const packageMatch = original.match(/^\s*package\s+([\w.]+)/m);
  const packageName = packageMatch ? packageMatch[1] : 'com.shrzu.assistant';

  const patched = `package ${packageName}

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.webkit.PermissionRequest
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.getcapacitor.BridgeActivity
import com.getcapacitor.BridgeWebChromeClient

// SHRZU_MIC_PERMISSION_CONFIGURED
class MainActivity : BridgeActivity() {
    companion object {
        private const val REQUEST_AUDIO_PERMISSION_CODE = 1001
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        ensureAudioPermission()
        configureWebViewPermissions()
    }

    private fun ensureAudioPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED
            ) {
                ActivityCompat.requestPermissions(
                    this,
                    arrayOf(
                        Manifest.permission.RECORD_AUDIO,
                        Manifest.permission.MODIFY_AUDIO_SETTINGS
                    ),
                    REQUEST_AUDIO_PERMISSION_CODE
                )
            }
        }
    }

    private fun configureWebViewPermissions() {
        val currentBridge = this.bridge ?: return
        val webView = currentBridge.webView ?: return
        webView.settings.mediaPlaybackRequiresUserGesture = false
        webView.webChromeClient = object : BridgeWebChromeClient(currentBridge) {
            override fun onPermissionRequest(request: PermissionRequest) {
                if (currentBridge.isTrustedOrigin(request.origin) &&
                    ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                ) {
                    runOnUiThread { request.grant(request.resources) }
                } else {
                    super.onPermissionRequest(request)
                }
            }
        }
    }
}
`;

  fs.writeFileSync(filePath, patched, 'utf8');
  console.log(`[configure-android] Patched ${filePath} for WebView & runtime mic permissions.`);
}

function main() {
  if (!fs.existsSync(androidRoot)) {
    console.error('[configure-android] android/ directory does not exist. Run "npx cap add android" first.');
    process.exit(1);
  }

  ensureManifestPermissions();

  const mainActivityPath = findMainActivity(javaRoot);
  if (!mainActivityPath) {
    console.warn(`[configure-android] MainActivity not found under ${javaRoot}.`);
    return;
  }

  if (mainActivityPath.endsWith('.kt')) {
    patchKotlinMainActivity(mainActivityPath);
  } else {
    patchJavaMainActivity(mainActivityPath);
  }
}

main();
