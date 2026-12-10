"""Add the home-screen widget and camera permission to the Android project that `npx cap add android` generates.
Run from the repo root after `cap add android` (CI does). Safe to run twice."""
import os, re, shutil, glob
ROOT = 'android/app/src/main'
PKG = 'com/perseveer/app'
here = os.path.dirname(os.path.abspath(__file__))
java_dir = os.path.join(ROOT, 'java', PKG)
for f in glob.glob(os.path.join(here, 'java', '*.java')): shutil.copy(f, java_dir)
for sub in ('layout', 'xml', 'drawable'):
    os.makedirs(os.path.join(ROOT, 'res', sub), exist_ok=True)
    for f in glob.glob(os.path.join(here, 'res', sub, '*.xml')): shutil.copy(f, os.path.join(ROOT, 'res', sub))
# register the widget plugin
ma = os.path.join(java_dir, 'MainActivity.java'); s = open(ma).read()
if 'WidgetPlugin' not in s:
    if 'super.onCreate(savedInstanceState);' in s:
        # Capacitor's template already has onCreate: register the plugin just before it runs
        s = s.replace('super.onCreate(savedInstanceState);', 'registerPlugin(WidgetPlugin.class);\n        super.onCreate(savedInstanceState);', 1)
    else:
        s = re.sub(r'public class MainActivity extends BridgeActivity\s*\{\s*\}', '''public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(WidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}''', s)
    assert 'WidgetPlugin' in s, 'MainActivity did not look as expected'
    open(ma, 'w').write(s)
# the receiver and the camera permission (for Lens)
mf = os.path.join(ROOT, 'AndroidManifest.xml'); m = open(mf).read()
if 'TodayWidget' not in m:
    m = m.replace('</application>', '''    <receiver android:name=".TodayWidget" android:exported="false" android:label="Perseveer · Today">
            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/today_widget_info" />
        </receiver>
    </application>''')
if 'android.permission.CAMERA' not in m:
    m = m.replace('</manifest>', '''    <uses-permission android:name="android.permission.CAMERA" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />
</manifest>''')
open(mf, 'w').write(m)
print('android: widget and camera added')
