# Import a game catalog and physical inventory

Keep one CSV for playable entries and a second for cases. A collection can include several games, and a game can come in more than one case. The two tables connect through IDs. Game IDs should stay stable even if you rename games later.

In **Import → Import file**, select both UTF-8 CSVs together. The order of the files does not matter. The preview shows the incoming totals and how many entries would be added. Confirm to merge. Existing game IDs retain their current metadata and play history. Export a JSON backup before making major changes. Use that backup to move all settings, covers, notes, sessions and shelves to another machine.

## Game catalog

```csv
ID,Game / content,Platform,Source IDs,Format,Review needed,Original platform
G01,Blue Hour,Handheld,B01,Physical,No,
G02,Red Hour,Handheld,B01 | B02,Physical,No,
G03,Red Hour,PC (Steam),S01,Digital license,No,
G04,Blue Hour,Console,A01,Account listed,Yes,
```

Required headers are `ID`, `Game / content`, `Platform` and `Source IDs`. For multiple links, separate IDs with a pipe. Optional columns include `Format`, `Platform family`, `Original platform`, `Edition / version`, `Included in`, `Acquisition dates`, `Genre`, `Mood` and `Review needed`.

- Each new game starts as **Unsorted** with no play history. Use **Account listed** to leave ownership unconfirmed. The importer adds those games to an **Account only** shelf unless a case is attached.
- A case link sets the store to **Physical**. A physical row needs at least one linked case. Digital references may remain unmatched.
- Mark **Review needed** as **Yes** to add the entry to the **Check edition** shelf.
- Name different platform versions in **Original platform** to distinguish them on the shelf.
- Retailer information, account names and external source references are omitted from imported notes.

## Box inventory

```csv
ID,Platform,Box title,Quantity,Edition / packaging,Visible spine language
B01,Handheld,The Hours Collection,1,Double pack,English
B02,Handheld,Red Hour,2,First edition,Japanese
```

Every box needs a unique `ID`, `Platform` and `Box title`. Quantity defaults to one. Restrict it to 1–100 copies per row. The importer rejects duplicate IDs and boxes with no linked game. If a box has **Review needed** set to **Yes**, a nonempty **Photographed platform** takes precedence for grouping.

In this example **My library** gains four entries. **Physical cases** shows three cases, with two playable games in the double pack. Reimporting unchanged files adds nothing. Changes to an existing game or package can be made in its editor.
