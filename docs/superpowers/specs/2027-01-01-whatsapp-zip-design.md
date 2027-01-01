# WhatsApp `.zip` import: design

Follows the [`.txt` import](2027-01-01-whatsapp-txt-design.md). Issue: #2.

## Intent

WhatsApp often gives a `.zip` (on iPhone, always). Loading it directly saves opening it by hand.

## Approaches

1. **A small reader of our own (picked).** It reads the archive's index, then only the chat's bytes, and the browser's `DecompressionStream` unpacks them. Photos and videos are never read, whatever the archive's size.
2. A library such as `fflate`: a new dependency, and its simple use needs the whole archive in memory.

## Design

- **Detection** is by content, not by file name.
- **Which file is the chat:** `_chat.txt` (iPhone), else the `.txt` with "WhatsApp" in its name (Android), else the only `.txt`. Files that macOS adds are ignored.
- **Errors:** no chat, several candidates, a password, damage, or an archive over 4 GB give one message: open the `.zip` and load the `.txt` inside.
- The archive is read only in the browser, like every export.
