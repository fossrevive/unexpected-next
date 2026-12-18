package juloo.keyboard2;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.preference.PreferenceManager;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import juloo.keyboard2.prefs.LayoutsPreference;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure Java Storage Access Framework (SAF) backup/restore helper for
 * SharedPreferences + custom XML layouts. Requires zero storage permissions.
 */
public final class SettingsBackup
{
  public static final String BACKUP_FORMAT = "unexpected-keyboard-next-backup";
  public static final int BACKUP_VERSION = 1;
  private static final int MAX_IMPORT_BYTES = 8 * 1024 * 1024; // 8 MiB safety cap

  private SettingsBackup() {}

  public static final class CustomLayoutEntry
  {
    public final int index;
    public final String name;
    public final String xml;

    public CustomLayoutEntry(int index, String name, String xml)
    {
      this.index = index;
      this.name = name;
      this.xml = xml;
    }
  }

  public static final class ImportSummary
  {
    public final int preferenceCount;
    public final int customLayoutCount;

    public ImportSummary(int preferenceCount, int customLayoutCount)
    {
      this.preferenceCount = preferenceCount;
      this.customLayoutCount = customLayoutCount;
    }
  }

  public static SharedPreferences getWritablePrefs(Context ctx)
  {
    return PreferenceManager.getDefaultSharedPreferences(ctx);
  }

  /** Export all SharedPreferences and custom XML layouts as a single JSON bundle. */
  public static ImportSummary exportBackup(Context ctx, Uri uri) throws Exception
  {
    SharedPreferences prefs = getWritablePrefs(ctx);
    Map<String, ?> all = prefs.getAll();
    if (all.isEmpty())
    {
      SharedPreferences protectedPrefs = DirectBootAwarePreferences.get_shared_preferences(ctx);
      if (protectedPrefs != null)
        all = protectedPrefs.getAll();
    }

    JSONObject root = new JSONObject();
    root.put("format", BACKUP_FORMAT);
    root.put("version", BACKUP_VERSION);
    root.put("app_id", ctx.getPackageName());
    root.put("exported_at_ms", System.currentTimeMillis());

    JSONObject prefsObj = new JSONObject();
    List<String> keys = new ArrayList<String>(all.keySet());
    Collections.sort(keys);
    for (String key : keys)
    {
      Object val = all.get(key);
      JSONObject entry = encodePrefValue(val);
      if (entry != null)
        prefsObj.put(key, entry);
    }
    root.put("preferences", prefsObj);

    List<CustomLayoutEntry> customLayouts = getCustomLayouts(prefs);
    JSONArray layoutsArr = new JSONArray();
    for (CustomLayoutEntry cl : customLayouts)
    {
      JSONObject item = new JSONObject();
      item.put("index", cl.index);
      item.put("name", cl.name != null ? cl.name : "");
      item.put("xml", cl.xml);
      layoutsArr.put(item);
    }
    root.put("custom_layouts", layoutsArr);

    writeUriUtf8(ctx, uri, root.toString(2));
    return new ImportSummary(prefsObj.length(), customLayouts.size());
  }

  /**
   * Import a JSON bundle exported by [exportBackup], validating all preference
   * types and custom layout XMLs before applying any changes.
   */
  public static ImportSummary importBackup(Context ctx, Uri uri) throws Exception
  {
    String raw = readUriUtf8(ctx, uri, MAX_IMPORT_BYTES);
    JSONObject root;
    try
    {
      root = new JSONObject(raw);
    }
    catch (JSONException e)
    {
      throw new Exception("Invalid JSON backup file: " + e.getMessage(), e);
    }

    String format = root.optString("format", "");
    if (!format.isEmpty() && !BACKUP_FORMAT.equals(format))
      throw new Exception("Unsupported backup format: " + format);

    JSONObject prefsObj = root.optJSONObject("preferences");
    if (prefsObj == null)
      throw new Exception("Backup JSON is missing the 'preferences' object.");

    List<DecodedPref> decoded = new ArrayList<DecodedPref>();
    Iterator<String> it = prefsObj.keys();
    while (it.hasNext())
    {
      String key = it.next();
      Object rawEntry = prefsObj.get(key);
      decoded.add(decodePrefValue(key, rawEntry));
    }

    // Validate any custom layouts inside the serialized "layouts" preference.
    int validatedCustomCount = 0;
    boolean hasLayoutsPref = false;
    for (DecodedPref dp : decoded)
    {
      if ("layouts".equals(dp.key) && dp.value instanceof String)
      {
        hasLayoutsPref = true;
        validatedCustomCount = validateLayoutsPrefJson((String)dp.value);
      }
    }

    // Also validate standalone custom_layouts array if present.
    JSONArray customArr = root.optJSONArray("custom_layouts");
    List<LayoutsPreference.Layout> fallbackLayouts = null;
    if (customArr != null)
    {
      for (int i = 0; i < customArr.length(); i++)
      {
        JSONObject item = customArr.optJSONObject(i);
        if (item == null)
          throw new Exception("custom_layouts[" + i + "] must be a JSON object.");
        String xml = item.optString("xml", null);
        if (xml == null || xml.trim().isEmpty())
          throw new Exception("custom_layouts[" + i + "] is missing 'xml'.");
        try
        {
          KeyboardData.load_string_exn(xml);
        }
        catch (Exception e)
        {
          throw new Exception("Invalid XML in custom_layouts[" + i + "]: " + e.getMessage(), e);
        }
        if (!hasLayoutsPref)
        {
          if (fallbackLayouts == null)
            fallbackLayouts = new ArrayList<LayoutsPreference.Layout>();
          fallbackLayouts.add(LayoutsPreference.CustomLayout.parse(xml));
          validatedCustomCount++;
        }
      }
    }

    SharedPreferences prefs = getWritablePrefs(ctx);
    SharedPreferences.Editor editor = prefs.edit();
    editor.clear();
    for (DecodedPref dp : decoded)
      applyDecodedPref(editor, dp);
    if (fallbackLayouts != null && !fallbackLayouts.isEmpty())
      LayoutsPreference.save_layout_entries(editor, fallbackLayouts);
    if (!editor.commit())
      throw new IOException("Failed to persist imported preferences.");

    Config.migrate(prefs);
    if (android.os.Build.VERSION.SDK_INT >= 24)
      DirectBootAwarePreferences.get_protected_prefs(ctx).edit().clear().commit();
    DirectBootAwarePreferences.copy_preferences_to_protected_storage(ctx, prefs);
    return new ImportSummary(decoded.size(), validatedCustomCount);
  }

  /**
   * Import a standalone upstream .xml layout file, strictly validating it via
   * KeyboardData.load_string_exn so XML parse errors are reported explicitly.
   */
  public static CustomLayoutEntry importLayoutXml(Context ctx, Uri uri) throws Exception
  {
    String xml = readUriUtf8(ctx, uri, MAX_IMPORT_BYTES);
    if (xml.trim().isEmpty())
      throw new Exception("The selected XML file is empty.");
    KeyboardData parsed = KeyboardData.load_string_exn(xml);
    if (parsed.rows == null || parsed.rows.isEmpty())
      throw new Exception("Layout XML contains no <row> elements.");

    int index = saveCustomLayout(ctx, xml, -1);
    String displayName = (parsed.name != null && !parsed.name.trim().isEmpty())
        ? parsed.name.trim()
        : ("Custom layout #" + (index + 1));
    return new CustomLayoutEntry(index, displayName, xml);
  }

  /** Export a layout XML string to the user-selected SAF document URI. */
  public static void exportLayoutXml(Context ctx, Uri uri, String xml) throws Exception
  {
    if (xml == null || xml.trim().isEmpty())
      throw new Exception("Layout XML is empty.");
    KeyboardData.load_string_exn(xml);
    writeUriUtf8(ctx, uri, xml);
  }

  /** Save or replace a custom layout XML in preferences and sync direct-boot storage. */
  public static int saveCustomLayout(Context ctx, String xml, int replaceIndex) throws Exception
  {
    KeyboardData.load_string_exn(xml);
    SharedPreferences prefs = getWritablePrefs(ctx);
    List<LayoutsPreference.Layout> items = LayoutsPreference.load_layout_entries(prefs);
    LayoutsPreference.CustomLayout entry = LayoutsPreference.CustomLayout.parse(xml);
    int targetIndex;
    if (replaceIndex >= 0 && replaceIndex < items.size())
    {
      items.set(replaceIndex, entry);
      targetIndex = replaceIndex;
    }
    else
    {
      items.add(entry);
      targetIndex = items.size() - 1;
    }
    SharedPreferences.Editor editor = prefs.edit();
    LayoutsPreference.save_layout_entries(editor, items);
    if (!editor.commit())
      throw new IOException("Failed to save custom layout to preferences.");
    DirectBootAwarePreferences.copy_preferences_to_protected_storage(ctx, prefs);
    return targetIndex;
  }

  /** List all CustomLayout entries currently configured in preferences. */
  public static List<CustomLayoutEntry> getCustomLayouts(SharedPreferences prefs)
  {
    List<CustomLayoutEntry> result = new ArrayList<CustomLayoutEntry>();
    List<LayoutsPreference.Layout> items = LayoutsPreference.load_layout_entries(prefs);
    for (int i = 0; i < items.size(); i++)
    {
      LayoutsPreference.Layout item = items.get(i);
      if (item instanceof LayoutsPreference.CustomLayout)
      {
        LayoutsPreference.CustomLayout cl = (LayoutsPreference.CustomLayout)item;
        String name = (cl.parsed != null && cl.parsed.name != null && !cl.parsed.name.trim().isEmpty())
            ? cl.parsed.name.trim()
            : ("Custom layout " + (i + 1));
        result.add(new CustomLayoutEntry(i, name, cl.xml));
      }
    }
    return result;
  }

  public static List<CustomLayoutEntry> getCustomLayouts(Context ctx)
  {
    return getCustomLayouts(getWritablePrefs(ctx));
  }

  /** Pure-Java filename sanitizer for suggested SAF document filenames. */
  public static String sanitizeFilename(String name, String fallback)
  {
    if (name == null)
      return fallback;
    String cleaned = name.trim().replaceAll("[^A-Za-z0-9._-]+", "_");
    cleaned = cleaned.replaceAll("^_+|_+$", "");
    return cleaned.isEmpty() ? fallback : cleaned;
  }

  private static int validateLayoutsPrefJson(String jsonStr) throws Exception
  {
    int customCount = 0;
    JSONArray arr;
    try
    {
      arr = new JSONArray(jsonStr);
    }
    catch (JSONException e)
    {
      throw new Exception("Invalid 'layouts' JSON array: " + e.getMessage(), e);
    }
    for (int i = 0; i < arr.length(); i++)
    {
      Object obj = arr.get(i);
      if (obj instanceof JSONObject)
      {
        JSONObject layoutObj = (JSONObject)obj;
        if ("custom".equals(layoutObj.optString("kind", "")))
        {
          String xml = layoutObj.optString("xml", null);
          if (xml == null)
            throw new Exception("Custom layout at layouts[" + i + "] has no 'xml' field.");
          try
          {
            KeyboardData.load_string_exn(xml);
          }
          catch (Exception e)
          {
            throw new Exception("Invalid XML in layouts[" + i + "]: " + e.getMessage(), e);
          }
          customCount++;
        }
      }
    }
    return customCount;
  }

  private static JSONObject encodePrefValue(Object val) throws JSONException
  {
    JSONObject obj = new JSONObject();
    if (val instanceof Boolean)
    {
      obj.put("type", "boolean");
      obj.put("value", ((Boolean)val).booleanValue());
    }
    else if (val instanceof Integer)
    {
      obj.put("type", "int");
      obj.put("value", ((Integer)val).intValue());
    }
    else if (val instanceof Long)
    {
      obj.put("type", "long");
      obj.put("value", ((Long)val).longValue());
    }
    else if (val instanceof Float)
    {
      Float f = (Float)val;
      if (f.isNaN() || f.isInfinite())
        return null;
      obj.put("type", "float");
      obj.put("value", f.doubleValue());
    }
    else if (val instanceof String)
    {
      obj.put("type", "string");
      obj.put("value", (String)val);
    }
    else if (val instanceof Set)
    {
      obj.put("type", "string_set");
      JSONArray arr = new JSONArray();
      for (Object item : (Set<?>)val)
      {
        if (item != null)
          arr.put(String.valueOf(item));
      }
      obj.put("value", arr);
    }
    else
    {
      return null;
    }
    return obj;
  }

  private static DecodedPref decodePrefValue(String key, Object rawEntry) throws Exception
  {
    if (rawEntry instanceof JSONObject)
    {
      JSONObject obj = (JSONObject)rawEntry;
      String type = obj.optString("type", "");
      if (!obj.has("value"))
        throw new Exception("Preference '" + key + "' is missing 'value'.");
      switch (type)
      {
        case "boolean":
          return new DecodedPref(key, "boolean", Boolean.valueOf(obj.getBoolean("value")));
        case "int":
          return new DecodedPref(key, "int", Integer.valueOf(obj.getInt("value")));
        case "long":
          return new DecodedPref(key, "long", Long.valueOf(obj.getLong("value")));
        case "float":
        {
          double d = obj.getDouble("value");
          if (Double.isNaN(d) || Double.isInfinite(d))
            throw new Exception("Preference '" + key + "' has non-finite float value.");
          return new DecodedPref(key, "float", Float.valueOf((float)d));
        }
        case "string":
          return new DecodedPref(key, "string", obj.getString("value"));
        case "string_set":
        {
          JSONArray arr = obj.getJSONArray("value");
          Set<String> set = new HashSet<String>();
          for (int i = 0; i < arr.length(); i++)
            set.add(arr.getString(i));
          return new DecodedPref(key, "string_set", set);
        }
        default:
          throw new Exception("Unknown preference type '" + type + "' for key '" + key + "'.");
      }
    }
    // Defensive fallback for plain JSON primitive values.
    if (rawEntry instanceof Boolean)
      return new DecodedPref(key, "boolean", rawEntry);
    if (rawEntry instanceof Integer)
      return new DecodedPref(key, "int", rawEntry);
    if (rawEntry instanceof Long)
      return new DecodedPref(key, "long", rawEntry);
    if (rawEntry instanceof Double)
      return new DecodedPref(key, "float", Float.valueOf(((Double)rawEntry).floatValue()));
    if (rawEntry instanceof String)
      return new DecodedPref(key, "string", rawEntry);
    throw new Exception("Unsupported value format for preference '" + key + "'.");
  }

  @SuppressWarnings("unchecked")
  private static void applyDecodedPref(SharedPreferences.Editor editor, DecodedPref dp)
  {
    switch (dp.type)
    {
      case "boolean":
        editor.putBoolean(dp.key, ((Boolean)dp.value).booleanValue());
        break;
      case "int":
        editor.putInt(dp.key, ((Integer)dp.value).intValue());
        break;
      case "long":
        editor.putLong(dp.key, ((Long)dp.value).longValue());
        break;
      case "float":
        editor.putFloat(dp.key, ((Float)dp.value).floatValue());
        break;
      case "string":
        editor.putString(dp.key, (String)dp.value);
        break;
      case "string_set":
        editor.putStringSet(dp.key, (Set<String>)dp.value);
        break;
    }
  }

  private static final class DecodedPref
  {
    final String key;
    final String type;
    final Object value;

    DecodedPref(String key, String type, Object value)
    {
      this.key = key;
      this.type = type;
      this.value = value;
    }
  }

  public static String readUriUtf8(Context ctx, Uri uri, int maxBytes) throws IOException
  {
    InputStream in = ctx.getContentResolver().openInputStream(uri);
    if (in == null)
      throw new IOException("Unable to open input stream for selected file.");
    try
    {
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      byte[] buf = new byte[8192];
      int total = 0;
      int n;
      while ((n = in.read(buf)) != -1)
      {
        total += n;
        if (total > maxBytes)
          throw new IOException("File exceeds maximum allowed size (" + (maxBytes / (1024 * 1024)) + " MiB).");
        out.write(buf, 0, n);
      }
      return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }
    finally
    {
      in.close();
    }
  }

  public static void writeUriUtf8(Context ctx, Uri uri, String content) throws IOException
  {
    OutputStream out = ctx.getContentResolver().openOutputStream(uri, "wt");
    if (out == null)
      out = ctx.getContentResolver().openOutputStream(uri);
    if (out == null)
      throw new IOException("Unable to open output stream for destination file.");
    try
    {
      out.write(content.getBytes(StandardCharsets.UTF_8));
      out.flush();
    }
    finally
    {
      out.close();
    }
  }
}
