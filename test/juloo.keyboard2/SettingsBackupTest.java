package juloo.keyboard2;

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
}
