package juloo.keyboard2;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.preference.Preference;
import android.preference.PreferenceActivity;
import android.widget.Toast;
import java.util.List;

public class SettingsActivity extends PreferenceActivity
{
  private static final int REQ_EXPORT_BACKUP = 1001;
  private static final int REQ_IMPORT_BACKUP = 1002;
  private static final int REQ_IMPORT_LAYOUT_XML = 1003;
  private static final int REQ_EXPORT_LAYOUT_XML = 1004;
  private static final int REQ_LAYOUT_MAKER = 1005;
  private static final int REQ_EXPORT_CLIPBOARD_PINS = 1006;
  private static final int REQ_IMPORT_CLIPBOARD_PINS = 1007;

  private String _pendingExportXml = null;
  private boolean _replacePinsOnImport = false;

  @Override
  public void onCreate(Bundle savedInstanceState)
  {
    super.onCreate(savedInstanceState);
    // The preferences can't be read when in direct-boot mode. Avoid crashing
    // and don't allow changing the settings.
    // Run the config migration on this prefs as it might be different from the
    // one used by the keyboard, which have been migrated.
    try
    {
      Config.migrate(getPreferenceManager().getSharedPreferences());
    }
    catch (Exception _e) { fallbackEncrypted(); return; }
    addPreferencesFromResource(R.xml.settings);

    boolean foldableDevice = FoldStateTracker.isFoldableDevice(this);
    findPreference("margin_bottom_portrait_unfolded").setEnabled(foldableDevice);
    findPreference("margin_bottom_landscape_unfolded").setEnabled(foldableDevice);
    findPreference("horizontal_margin_portrait_unfolded").setEnabled(foldableDevice);
    findPreference("horizontal_margin_landscape_unfolded").setEnabled(foldableDevice);
    findPreference("keyboard_height_unfolded").setEnabled(foldableDevice);
    findPreference("keyboard_height_landscape_unfolded").setEnabled(foldableDevice);

    bindActionPreferences();
  }

  private void bindActionPreferences()
  {
    bindClick("open_layout_maker", new Runnable()
    {
      @Override
      public void run() { openLayoutMakerChooser(); }
    });
    bindClick("import_layout_xml", new Runnable()
    {
      @Override
      public void run() { startOpenDocument(REQ_IMPORT_LAYOUT_XML); }
    });
    bindClick("export_layout_xml", new Runnable()
    {
      @Override
      public void run() { startExportLayoutXmlFlow(); }
    });
    bindClick("export_settings_json", new Runnable()
    {
      @Override
      public void run()
      {
        startCreateDocument(REQ_EXPORT_BACKUP, "application/json",
            SettingsBackup.formatBackupFilenameNow());
      }
    });
    bindClick("import_settings_json", new Runnable()
    {
      @Override
      public void run() { startOpenDocument(REQ_IMPORT_BACKUP); }
    });
    bindClick("export_clipboard_pins", new Runnable()
    {
      @Override
      public void run()
      {
        startCreateDocument(REQ_EXPORT_CLIPBOARD_PINS, "application/json",
            SettingsBackup.formatClipboardPinsFilenameNow());
      }
    });
    bindClick("import_clipboard_pins", new Runnable()
    {
      @Override
      public void run() { startImportClipboardPinsFlow(); }
    });
  }

  private void startImportClipboardPinsFlow()
  {
    String[] options = new String[]{
      getString(R.string.clipboard_pins_import_merge),
      getString(R.string.clipboard_pins_import_replace)
    };
    new AlertDialog.Builder(this)
      .setTitle(R.string.pref_import_clipboard_pins_title)
      .setItems(options, new DialogInterface.OnClickListener()
      {
        @Override
        public void onClick(DialogInterface _dialog, int which)
        {
          _replacePinsOnImport = (which == 1);
          startOpenDocument(REQ_IMPORT_CLIPBOARD_PINS);
        }
      })
      .setNegativeButton(android.R.string.cancel, null)
      .show();
  }

  private void bindClick(String key, final Runnable action)
  {
    Preference pref = findPreference(key);
    if (pref == null)
      return;
    pref.setOnPreferenceClickListener(new Preference.OnPreferenceClickListener()
    {
      @Override
      public boolean onPreferenceClick(Preference _preference)
      {
        action.run();
        return true;
      }
    });
  }

  private void openLayoutMakerChooser()
  {
    final List<SettingsBackup.CustomLayoutEntry> customLayouts =
        SettingsBackup.getCustomLayouts(this);
    String[] labels = new String[customLayouts.size() + 2];
    labels[0] = getString(R.string.backup_create_new_layout);
    labels[1] = getString(R.string.backup_copy_active_layout);
    for (int i = 0; i < customLayouts.size(); i++)
      labels[i + 2] = "Edit: " + customLayouts.get(i).name;

    new AlertDialog.Builder(this)
      .setTitle(R.string.backup_choose_layout_edit)
      .setItems(labels, new DialogInterface.OnClickListener()
      {
        @Override
        public void onClick(DialogInterface _dialog, int which)
        {
          if (which == 0)
            launchLayoutMaker(-1, null);
          else if (which == 1)
            openCopyFromActiveKeyboardChooser();
          else
          {
            SettingsBackup.CustomLayoutEntry entry = customLayouts.get(which - 2);
            launchLayoutMaker(entry.index, entry.xml);
          }
        }
      })
      .setNegativeButton(android.R.string.cancel, null)
      .show();
  }

  private void openCopyFromActiveKeyboardChooser()
  {
    final List<SettingsBackup.ActiveKeyboardEntry> active =
        SettingsBackup.getActiveKeyboardEntries(this);
    if (active.isEmpty())
    {
      showMessageDialog(getString(R.string.backup_copy_active_layout),
          getString(R.string.backup_no_active_keyboards));
      return;
    }
    String[] labels = new String[active.size()];
    for (int i = 0; i < active.size(); i++)
      labels[i] = active.get(i).label;

    new AlertDialog.Builder(this)
      .setTitle(R.string.backup_choose_active_keyboard)
      .setItems(labels, new DialogInterface.OnClickListener()
      {
        @Override
        public void onClick(DialogInterface _dialog, int which)
        {
          SettingsBackup.ActiveKeyboardEntry entry = active.get(which);
          String copiedXml = SettingsBackup.appendCopySuffixToLayoutName(entry.xml);
          launchLayoutMaker(-1, copiedXml);
        }
      })
      .setNegativeButton(android.R.string.cancel, null)
      .show();
  }

  private void launchLayoutMaker(int layoutIndex, String initialXml)
  {
    Intent intent = new Intent(this, LayoutMakerActivity.class);
    intent.putExtra(LayoutMakerActivity.EXTRA_LAYOUT_INDEX, layoutIndex);
    if (initialXml != null)
      intent.putExtra(LayoutMakerActivity.EXTRA_INITIAL_XML, initialXml);
    startActivityForResult(intent, REQ_LAYOUT_MAKER);
  }

  private void startExportLayoutXmlFlow()
  {
    final List<SettingsBackup.CustomLayoutEntry> customLayouts =
        SettingsBackup.getCustomLayouts(this);
    if (customLayouts.isEmpty())
    {
      showMessageDialog(getString(R.string.pref_export_layout_xml_title),
          getString(R.string.backup_no_custom_layouts));
      return;
    }
    if (customLayouts.size() == 1)
    {
      beginExportCustomLayout(customLayouts.get(0));
      return;
    }
    String[] labels = new String[customLayouts.size()];
    for (int i = 0; i < customLayouts.size(); i++)
      labels[i] = customLayouts.get(i).name;

    new AlertDialog.Builder(this)
      .setTitle(R.string.backup_choose_layout_export)
      .setItems(labels, new DialogInterface.OnClickListener()
      {
        @Override
        public void onClick(DialogInterface _dialog, int which)
        {
          beginExportCustomLayout(customLayouts.get(which));
        }
      })
      .setNegativeButton(android.R.string.cancel, null)
      .show();
  }

  private void beginExportCustomLayout(SettingsBackup.CustomLayoutEntry entry)
  {
    _pendingExportXml = entry.xml;
    String filename = SettingsBackup.sanitizeFilename(entry.name, "custom_layout") + ".xml";
    startCreateDocument(REQ_EXPORT_LAYOUT_XML, "text/xml", filename);
  }

  private void startCreateDocument(int requestCode, String mimeType, String suggestedName)
  {
    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
    intent.addCategory(Intent.CATEGORY_OPENABLE);
    intent.setType(mimeType);
    intent.putExtra(Intent.EXTRA_TITLE, suggestedName);
    startActivityForResult(intent, requestCode);
  }

  private void startOpenDocument(int requestCode)
  {
    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
    intent.addCategory(Intent.CATEGORY_OPENABLE);
    intent.setType("*/*");
    startActivityForResult(intent, requestCode);
  }

  @Override
  protected void onActivityResult(int requestCode, int resultCode, Intent data)
  {
    super.onActivityResult(requestCode, resultCode, data);
    if (requestCode == REQ_LAYOUT_MAKER)
    {
      if (resultCode == Activity.RESULT_OK)
        recreate();
      return;
    }
    if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null)
    {
      if (requestCode == REQ_EXPORT_LAYOUT_XML)
        _pendingExportXml = null;
      return;
    }
    Uri uri = data.getData();
    try
    {
      switch (requestCode)
      {
        case REQ_EXPORT_BACKUP:
        {
          SettingsBackup.ImportSummary summary = SettingsBackup.exportBackup(this, uri);
          Toast.makeText(this,
              "Exported " + summary.preferenceCount + " settings and "
                  + summary.customLayoutCount + " custom layout(s).",
              Toast.LENGTH_LONG).show();
          break;
        }
        case REQ_IMPORT_BACKUP:
        {
          SettingsBackup.ImportSummary summary = SettingsBackup.importBackup(this, uri);
          Toast.makeText(this,
              "Imported " + summary.preferenceCount + " settings and "
                  + summary.customLayoutCount + " custom layout(s).",
              Toast.LENGTH_LONG).show();
          recreate();
          break;
        }
        case REQ_IMPORT_LAYOUT_XML:
        {
          SettingsBackup.CustomLayoutEntry imported = SettingsBackup.importLayoutXml(this, uri);
          Toast.makeText(this,
              "Imported layout \"" + imported.name + "\" as Layout #" + (imported.index + 1) + ".",
              Toast.LENGTH_LONG).show();
          recreate();
          break;
        }
        case REQ_EXPORT_LAYOUT_XML:
        {
          String xml = _pendingExportXml;
          _pendingExportXml = null;
          SettingsBackup.exportLayoutXml(this, uri, xml);
          Toast.makeText(this, "Exported layout XML.", Toast.LENGTH_SHORT).show();
          break;
        }
        case REQ_EXPORT_CLIPBOARD_PINS:
        {
          int count = SettingsBackup.exportClipboardPins(this, uri);
          Toast.makeText(this,
              "Exported " + count + " pinned clipboard item(s).",
              Toast.LENGTH_LONG).show();
          break;
        }
        case REQ_IMPORT_CLIPBOARD_PINS:
        {
          int[] counts = SettingsBackup.importClipboardPins(this, uri, _replacePinsOnImport);
          Toast.makeText(this,
              (_replacePinsOnImport ? "Replaced with " : "Imported ")
                  + counts[0] + " pin(s) (" + counts[1] + " total).",
              Toast.LENGTH_LONG).show();
          break;
        }
      }
    }
    catch (Exception e)
    {
      String msg = e.getMessage();
      if (msg == null || msg.trim().isEmpty())
        msg = e.getClass().getSimpleName();
      showMessageDialog(getString(R.string.backup_error_title), msg);
    }
  }

  private void showMessageDialog(String title, String message)
  {
    new AlertDialog.Builder(this)
      .setTitle(title)
      .setMessage(message)
      .setPositiveButton(android.R.string.ok, null)
      .show();
  }

  void fallbackEncrypted()
  {
    // Can't communicate with the user here.
    finish();
  }

  protected void onStop()
  {
    DirectBootAwarePreferences
      .copy_preferences_to_protected_storage(this,
          getPreferenceManager().getSharedPreferences());
    super.onStop();
  }
}
