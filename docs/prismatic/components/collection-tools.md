<!-- GENERATED:BEGIN by `npm run cards`. Do not edit inside this block; edit "Notes" below. -->
# Collection Tools (`collection-tools`)

| | |
|---|---|
| Component key | `collection-tools` |
| Versions in our exports | v10 (1 step) |
| Used in | dealhub-dev/sage-native-export.yml |
| Docs | https://prismatic.io/docs/components/collection-tools · `pdocs show '#502'` |

**Legend:** ✅ YAML key seen in a real export (safe to write) · ❓ docs label with no observed key (UNVERIFIED: get it from an export, never guess) · ⚠️ key seen in an export (safe to write) but not matched to a docs label · ≈ label matched to the key by name similarity (inference).

## `flatten` ("Flatten"): used in 1 step

> Flatten an array of arrays into a single array

| | YAML key | Docs label | Types seen | Example |
|---|---|---|---|---|
| ✅ | `listInput` | ≈ List | reference | `ref:getItems.results` |

<details><summary>Example from <code>examples/dealhub-dev/sage-native-export.yml</code> L837–848</summary>

```yaml
- action:
    component:
      isPublic: true
      key: collection-tools
      version: 10
    key: flatten
  description: ''
  inputs:
    listInput:
      type: reference
      value: getItems.results
  name: Flatten Items
```

</details>

## Other actions (docs only, input keys UNVERIFIED)

- `addKey` "Add Key/Value to Object": inputs Key, Object, Insert Path, Value
- `addMultipleKeys` "Add Multiple Key/Value to Object": inputs Dynamic Key/Values, Key/Values, Object, Insert Path
- `aggregate` "Aggregate": inputs Aggregate Function, Filter Function, List
- `append` "Append": inputs Element, List
- `applyFieldMapping` "Apply Field Mapping": inputs Field Mapping Rules, Source Object
- `chunks` "Chunks": inputs List, Number of Elements
- `combineCollections` "Combine Collection (Deprecated)": inputs Collections
- `concatenate` "Concatenate": inputs List, List
- `count` "Count": inputs Element, List
- `create` "Create List": inputs List Items
- `createObject` "Create Object": inputs Key & Value Pairs
- `deduplicate` "De-duplicate": inputs List
- `fieldValueMapping` "Field Value Mapping": inputs Key Mappings, Value Mappings
- `filter` "Filter": inputs Filter Function, List
- `first` "First": inputs List
- `toObject` "Key Value Pair List to Object": inputs Key/Value List
- `last` "Last": inputs List
- `length` "Length": inputs List
- `map` "Map": inputs Context Data, Filter Function, List, Transform (map) Function
- `fromObject` "Object to Key Value Pair List": inputs Object
- `processInOrder` "Process In Order": inputs Collection ID, Collection Length, Item, Item Index
- `remove` "Remove": inputs Element, List
- `selectItemFromList` "Select Item From List by Index": inputs Index, List
- `sort` "Sort": inputs List, Sort Comparison Function
- `takeFirst` "Take First": inputs List, Number of Elements
- `takeLast` "Take Last": inputs List, Number of Elements
- `validateJsonSchema` "Validate JSON Schema": inputs JSON Object, JSON Schema
- `validateXmlSchema` "Validate XML Schema": inputs XML, XML Schema

<!-- GENERATED:END -->

## Notes

_Hand-written. Add behavior, gotchas and decisions here, with sources._
