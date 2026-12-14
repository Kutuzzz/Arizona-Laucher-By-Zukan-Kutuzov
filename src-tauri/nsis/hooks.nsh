!define MUI_WELCOMEPAGE_TITLE_3LINES
!define MUI_FINISHPAGE_TITLE_3LINES
!define MUI_HEADERIMAGE_RIGHT

!macro NSIS_HOOK_POSTINSTALL
  ; Create an explicit Start Menu shortcut for the full uninstaller alongside the app shortcut
  CreateDirectory "$SMPROGRAMS\Arizona Launcher by Kutuzov"
  CreateShortcut "$SMPROGRAMS\Arizona Launcher by Kutuzov\Удалить Arizona Launcher by Kutuzov.lnk" "$INSTDIR\uninstall.exe" "" "$INSTDIR\uninstall.exe" 0
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Remove Start Menu uninstall shortcut and folder if empty
  Delete "$SMPROGRAMS\Arizona Launcher by Kutuzov\Удалить Arizona Launcher by Kutuzov.lnk"
  RMDir "$SMPROGRAMS\Arizona Launcher by Kutuzov"

  ; Complete clean removal of launcher settings, wallpapers cache, and WebView2 profile
  ; Note: User's GTA San Andreas / Arizona RP game directory is NEVER touched.
  RMDir /r "$APPDATA\Arizona Launcher by Kutuzov"
  RMDir /r "$APPDATA\dev.kutuzov.arizona.launcher"
  RMDir /r "$LOCALAPPDATA\dev.kutuzov.arizona.launcher"
  RMDir /r "$LOCALAPPDATA\Arizona Launcher by Kutuzov"
!macroend