package juloo.keyboard2;

import java.util.Calendar;
import java.util.TimeZone;
import org.junit.Test;
import static org.junit.Assert.*;

public class SettingsBackupTest
{
  @Test
  public void sanitizeFilename_handlesSpecialCharsAndBlank()
  {
    assertEquals("QWERTY_US", SettingsBackup.sanitizeFilename("QWERTY (US)", "custom"));
    assertEquals("my-layout_v1.2", SettingsBackup.sanitizeFilename("my-layout_v1.2", "custom"));
    assertEquals("custom", SettingsBackup.sanitizeFilename("   ///   ", "custom"));
    assertEquals("custom", SettingsBackup.sanitizeFilename(null, "custom"));
    assertEquals(".._foo_bar", SettingsBackup.sanitizeFilename("../foo\\bar", "custom"));
  }

  @Test
  public void formatBackupFilename_appendsDateTimeSuffix()
  {
    TimeZone utc = TimeZone.getTimeZone("UTC");
    Calendar cal = Calendar.getInstance(utc);
    cal.set(2026, Calendar.DECEMBER, 18, 22, 37, 45);
    assertEquals(
        "unexpected-keyboard-next-backup_20261218_2237.json",
        SettingsBackup.formatBackupFilename(cal.getTime(), utc));
  }

  @Test
  public void escapeXmlAttr_escapesSpecialCharacters()
  {
    assertEquals("a &amp; &lt;b&gt; &quot;c&quot;&#10;d",
        SettingsBackup.escapeXmlAttr("a & <b> \"c\"\nd"));
    assertEquals("", SettingsBackup.escapeXmlAttr(null));
  }

  @Test
  public void appendCopySuffixToLayoutName_isIdempotent()
  {
    String src = "<?xml version=\"1.0\"?>\n<keyboard name=\"QWERTY (US)\" script=\"latin\"></keyboard>";
    String copied = SettingsBackup.appendCopySuffixToLayoutName(src);
    assertTrue(copied.contains("name=\"QWERTY (US) (copy)\""));
    assertEquals(copied, SettingsBackup.appendCopySuffixToLayoutName(copied));

    String noName = "<keyboard script=\"latin\"></keyboard>";
    assertEquals(noName, SettingsBackup.appendCopySuffixToLayoutName(noName));
  }
}
