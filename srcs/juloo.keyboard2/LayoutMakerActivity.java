package juloo.keyboard2;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Toast;
import androidx.core.graphics.Insets;
import androidx.core.view.OnApplyWindowInsetsListener;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import java.io.ByteArrayInputStream;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Lightweight offline WebView host for the Visual Layout Maker.
 * Strictly blocks all non-asset URLs and never requests network or storage permissions.
 */
public class LayoutMakerActivity extends Activity
{
  public static final String EXTRA_LAYOUT_INDEX = "layout_index";
  public static final String EXTRA_INITIAL_XML = "initial_xml";

  private static final String ASSET_PREFIX = "file:///android_asset/layout_maker/";
  private static final String INDEX_URL = ASSET_PREFIX + "index.html";

  private static final int REQ_IMPORT_XML = 2001;
  private static final int REQ_EXPORT_XML = 2002;
  private static final int MAX_XML_BYTES = 2 * 1024 * 1024;

  private WebView _webView;
  private View _root;
  private LinearLayout _testBar;
  private EditText _testInput;

  private volatile int _targetLayoutIndex = -1;
  private volatile String _initialXml = "";
  private volatile String _pendingExportXml = null;
  private boolean _testBarVisible = false;

  @Override
  protected void onCreate(Bundle savedInstanceState)
  {
    super.onCreate(savedInstanceState);
    setContentView(R.layout.layout_maker_activity);

    Intent intent = getIntent();
    if (intent != null)
    {
      _targetLayoutIndex = intent.getIntExtra(EXTRA_LAYOUT_INDEX, -1);
      String passedXml = intent.getStringExtra(EXTRA_INITIAL_XML);
      if (passedXml != null && !passedXml.trim().isEmpty())
        _initialXml = passedXml;
    }
    if (_initialXml.isEmpty())
      _initialXml = readDefaultQwertyXml();

    _root = findViewById(R.id.layout_maker_root);
    ViewCompat.setOnApplyWindowInsetsListener(_root, new OnApplyWindowInsetsListener()
    {
      @Override
      public WindowInsetsCompat onApplyWindowInsets(View v, WindowInsetsCompat insets)
      {
        Insets bars = insets.getInsets(
            WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
        Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
        int bottom = Math.max(bars.bottom, ime.bottom);
        v.setPadding(bars.left, bars.top, bars.right, bottom);
        return WindowInsetsCompat.CONSUMED;
      }
    });
    ViewCompat.requestApplyInsets(_root);

    _testBar = (LinearLayout)findViewById(R.id.layout_maker_test_bar);
    _testInput = (EditText)findViewById(R.id.layout_maker_test_input);
    Button closeBtn = (Button)findViewById(R.id.layout_maker_test_close);
    closeBtn.setOnClickListener(new View.OnClickListener()
    {
      @Override
      public void onClick(View _v)
      {
        setTestBarVisible(false);
      }
    });

    _webView = (WebView)findViewById(R.id.layout_maker_webview);
    configureWebView(_webView);
    _webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
    _webView.loadUrl(INDEX_URL);
  }

  private void configureWebView(WebView wv)
  {
    WebSettings ws = wv.getSettings();
    ws.setJavaScriptEnabled(true);
    ws.setAllowFileAccess(true);
    ws.setAllowFileAccessFromFileURLs(false);
    ws.setAllowUniversalAccessFromFileURLs(false);
    ws.setAllowContentAccess(false);
    ws.setGeolocationEnabled(false);
    ws.setDomStorageEnabled(false);
    ws.setSaveFormData(false);
    ws.setBuiltInZoomControls(false);
    ws.setDisplayZoomControls(false);
    ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
    ws.setBlockNetworkImage(true);
    ws.setBlockNetworkLoads(true);

    wv.setWebViewClient(new WebViewClient()
    {
      @Override
      public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request)
      {
        String url = request != null && request.getUrl() != null ? request.getUrl().toString() : "";
        return !isAllowedAssetUrl(url);
      }

      @Override
      @SuppressWarnings("deprecation")
      public boolean shouldOverrideUrlLoading(WebView view, String url)
      {
        return !isAllowedAssetUrl(url);
      }

      @Override
      public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request)
      {
        String url = request != null && request.getUrl() != null ? request.getUrl().toString() : "";
        if (!isAllowedAssetUrl(url))
        {
          return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", null,
              new ByteArrayInputStream(new byte[0]));
        }
        return super.shouldInterceptRequest(view, request);
      }
      @Override
      public void onPageFinished(WebView view, String url)
      {
        super.onPageFinished(view, url);
        notifyTestModeChanged(_testBarVisible);
      }
    });
  }

  private void notifyTestModeChanged(boolean visible)
  {
    if (_webView == null)
      return;
    final String jsCall = "window.LayoutMakerHost && window.LayoutMakerHost.onTestModeChanged("
        + (visible ? "true" : "false") + ");";
    _webView.evaluateJavascript(jsCall, null);
  }

  private static boolean isAllowedAssetUrl(String url)
  {
    return url != null && url.startsWith(ASSET_PREFIX) && !url.contains("..");
  }

  private String readDefaultQwertyXml()
  {
    try
    {
      return Utils.read_all_utf8(getResources().openRawResource(R.raw.latn_qwerty_us));
    }
    catch (Exception _e)
    {
      return "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n"
          + "<keyboard name=\"Custom Layout\" script=\"latin\">\n"
          + "  <row>\n"
          + "    <key c=\"q\"/>\n"
          + "  </row>\n"
          + "</keyboard>\n";
    }
  }

  private void setTestBarVisible(boolean visible)
  {
    _testBarVisible = visible;
    _testBar.setVisibility(visible ? View.VISIBLE : View.GONE);
    notifyTestModeChanged(visible);
    final InputMethodManager imm = (InputMethodManager)getSystemService(Context.INPUT_METHOD_SERVICE);
    if (visible)
    {
      _testInput.post(new Runnable()
      {
        @Override
        public void run()
        {
          if (!_testBarVisible)
            return;
          _testInput.requestFocus();
          if (imm != null)
            imm.showSoftInput(_testInput, InputMethodManager.SHOW_IMPLICIT);
        }
      });
    }
    else
    {
      if (imm != null)
        imm.hideSoftInputFromWindow(_testInput.getWindowToken(), 0);
    }
  }

  @Override
  protected void onActivityResult(int requestCode, int resultCode, Intent data)
  {
    super.onActivityResult(requestCode, resultCode, data);
    if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null)
    {
      if (requestCode == REQ_EXPORT_XML)
        _pendingExportXml = null;
      return;
    }
    Uri uri = data.getData();
    try
    {
      if (requestCode == REQ_IMPORT_XML)
      {
        String xml = SettingsBackup.readUriUtf8(this, uri, MAX_XML_BYTES);
        KeyboardData.load_string_exn(xml);
        final String jsCall = "window.LayoutMakerHost && window.LayoutMakerHost.onXmlImported("
            + JSONObject.quote(xml) + ");";
        _webView.evaluateJavascript(jsCall, null);
      }
      else if (requestCode == REQ_EXPORT_XML)
      {
        String xml = _pendingExportXml;
        _pendingExportXml = null;
        SettingsBackup.exportLayoutXml(this, uri, xml);
        Toast.makeText(this, "Exported layout XML.", Toast.LENGTH_SHORT).show();
      }
    }
    catch (Exception e)
    {
      String msg = e.getMessage();
      if (msg == null || msg.trim().isEmpty())
        msg = e.getClass().getSimpleName();
      new AlertDialog.Builder(this)
        .setTitle(R.string.backup_error_title)
        .setMessage(msg)
        .setPositiveButton(android.R.string.ok, null)
        .show();
    }
  }

  @Override
  protected void onDestroy()
  {
    if (_webView != null)
    {
      _webView.removeJavascriptInterface("AndroidBridge");
      _webView.destroy();
      _webView = null;
    }
    super.onDestroy();
  }

  private final class Bridge
  {
    @JavascriptInterface
    public String getInitialXml()
    {
      return _initialXml;
    }

    @JavascriptInterface
    public int getTargetLayoutIndex()
    {
      return _targetLayoutIndex;
    }

    @JavascriptInterface
    public String validateXml(String xml)
    {
      JSONObject res = new JSONObject();
      try
      {
        KeyboardData parsed = KeyboardData.load_string_exn(xml);
        res.put("ok", true);
        res.put("name", parsed.name != null ? parsed.name : "");
        res.put("rows", parsed.rows != null ? parsed.rows.size() : 0);
      }
      catch (Exception e)
      {
        try
        {
          res.put("ok", false);
          res.put("error", e.getMessage() != null ? e.getMessage() : e.toString());
        }
        catch (Exception _ignored) {}
      }
      return res.toString();
    }

    @JavascriptInterface
    public String saveLayout(String xml)
    {
      JSONObject res = new JSONObject();
      try
      {
        KeyboardData parsed = KeyboardData.load_string_exn(xml);
        if (parsed.rows == null || parsed.rows.isEmpty())
          throw new Exception("Layout XML must contain at least one <row>.");
        int savedIndex = SettingsBackup.saveCustomLayout(
            LayoutMakerActivity.this, xml, _targetLayoutIndex);
        _targetLayoutIndex = savedIndex;
        setResult(Activity.RESULT_OK);
        res.put("ok", true);
        res.put("index", savedIndex);
        res.put("name", parsed.name != null ? parsed.name : ("Custom layout #" + (savedIndex + 1)));
      }
      catch (Exception e)
      {
        try
        {
          res.put("ok", false);
          res.put("error", e.getMessage() != null ? e.getMessage() : e.toString());
        }
        catch (Exception _ignored) {}
      }
      return res.toString();
    }

    @JavascriptInterface
    public void toggleTestInput()
    {
      runOnUiThread(new Runnable()
      {
        @Override
        public void run()
        {
          boolean show = (_testBar.getVisibility() != View.VISIBLE);
          setTestBarVisible(show);
        }
      });
    }

    @JavascriptInterface
    public String getActiveKeyboards()
    {
      JSONArray arr = new JSONArray();
      try
      {
        List<SettingsBackup.ActiveKeyboardEntry> entries =
            SettingsBackup.getActiveKeyboardEntries(LayoutMakerActivity.this);
        for (SettingsBackup.ActiveKeyboardEntry entry : entries)
        {
          JSONObject obj = new JSONObject();
          obj.put("index", entry.index);
          obj.put("label", entry.label);
          obj.put("kind", entry.sourceKind);
          arr.put(obj);
        }
      }
      catch (Exception _ignored) {}
      return arr.toString();
    }

    @JavascriptInterface
    public String getActiveKeyboardXml(int activeIndex)
    {
      JSONObject res = new JSONObject();
      try
      {
        List<SettingsBackup.ActiveKeyboardEntry> entries =
            SettingsBackup.getActiveKeyboardEntries(LayoutMakerActivity.this);
        for (SettingsBackup.ActiveKeyboardEntry entry : entries)
        {
          if (entry.index == activeIndex)
          {
            String xml = (_targetLayoutIndex < 0)
                ? SettingsBackup.appendCopySuffixToLayoutName(entry.xml)
                : entry.xml;
            res.put("ok", true);
            res.put("label", entry.label);
            res.put("xml", xml);
            return res.toString();
          }
        }
        res.put("ok", false);
        res.put("error", "Active keyboard #" + (activeIndex + 1) + " is no longer available.");
      }
      catch (Exception e)
      {
        try
        {
          res.put("ok", false);
          res.put("error", e.getMessage() != null ? e.getMessage() : e.toString());
        }
        catch (Exception _ignored) {}
      }
      return res.toString();
    }

    @JavascriptInterface
    public void requestImportXml()
    {
      runOnUiThread(new Runnable()
      {
        @Override
        public void run()
        {
          Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
          intent.addCategory(Intent.CATEGORY_OPENABLE);
          intent.setType("*/*");
          startActivityForResult(intent, REQ_IMPORT_XML);
        }
      });
    }

    @JavascriptInterface
    public void requestExportXml(final String xml)
    {
      runOnUiThread(new Runnable()
      {
        @Override
        public void run()
        {
          try
          {
            KeyboardData parsed = KeyboardData.load_string_exn(xml);
            _pendingExportXml = xml;
            String base = SettingsBackup.sanitizeFilename(parsed.name, "custom_layout");
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("text/xml");
            intent.putExtra(Intent.EXTRA_TITLE, base + ".xml");
            startActivityForResult(intent, REQ_EXPORT_XML);
          }
          catch (Exception e)
          {
            String msg = e.getMessage() != null ? e.getMessage() : e.toString();
            new AlertDialog.Builder(LayoutMakerActivity.this)
              .setTitle(R.string.backup_error_title)
              .setMessage(msg)
              .setPositiveButton(android.R.string.ok, null)
              .show();
          }
        }
      });
    }

    @JavascriptInterface
    public void closeEditor()
    {
      runOnUiThread(new Runnable()
      {
        @Override
        public void run()
        {
          finish();
        }
      });
    }
  }
}
