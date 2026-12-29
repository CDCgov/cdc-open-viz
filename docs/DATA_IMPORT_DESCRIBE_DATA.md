# Data Import: How “Describe Data” Works

The key idea is:

> Describe Data is a data-shaping step. It does not choose the visual direction of the finished chart.

For example, choosing **Horizontal** means that dates, categories, or geographies are stored across columns in the imported file. It does not make a bar chart horizontal.

## Where Describe Data fits in the import flow

For a standalone visualization, the **Data Source** table provides **Preview**, **Download**, **Edit**, and **Remove** for the current source. In **Edit**, **Replace File** and **Replace File with URL** change the source. **Reset configuration**, next to **Data Configuration**, clears the data layout and column assignments while keeping the imported source. **Remove** opens the existing reset confirmation for the source and its visualization settings.

When a CSV or JSON file is loaded, COVE can hold two versions of the data:

1. `data` is the imported, row-based source data.
2. `formattedData` is a generated snapshot of the standardized result produced from the Describe Data answers.

The answers themselves are saved in `dataDescription`. Whenever an answer changes, COVE runs the transformation again and updates `formattedData`.

New standalone imports and datasets assigned to dashboard rows or widgets start with **Vertical** and **One Series** selected. A green check marks each selected card. Existing saved selections are used when you reopen a configuration.

```text
CSV or JSON
    ↓ parsed into objects
config.data (source rows)
    +
config.dataDescription (Describe Data answers)
    ↓ transformation
config.formattedData (configuration-ready rows)
    ↓
Configure screens and visualization runtime
```

Later configuration uses the columns in the transformed data shape. In a chart, for example, one resulting column can be selected for the date/category axis and other resulting columns can be selected as series. Properties preserved as dimensions can later be used as filters. Describe Data shapes those available columns; it does not fully configure the axes, series, or filters by itself.

### What visualizations consume

Visualizations should operate on the **effective transformed data**, but they should not require `formattedData` to be permanently present in a saved configuration. `formattedData` is an editor/runtime artifact rather than an authorable source field, and some save or loading flows omit it.

When `formattedData` is present, supporting visualizations such as Chart and Map use it instead of the raw `data`. When it is absent, they can regenerate the same shape by applying `dataDescription` to `data`, including data fetched from a URL. Conceptually, the lookup is:

```text
effective data =
    formattedData, when available
    otherwise transform(data, dataDescription)
    otherwise raw data
```

The important contract is therefore the transformed **shape**, not the continued presence of the `formattedData` property. The raw `data` and the shaping instructions in `dataDescription` remain the reproducible source for that shape.

### Data preview tools

Data Configuration shows an informational notice when COVE selects **Vertical** and **One Series** as defaults. The notice clears when you change the layout.

The right-hand data pane provides three tabs for standalone visualizations with imported rows and the standard Describe Data flow.

- **Data Preview** remains the default and shows the existing preview table.
- **Data Comparison** shows a table of original data with a table of formatted data below it.
- **Data Description** shows the dimensions of the original dataset and a column summary, followed by the first five rows. In narrower panes, the summary scrolls horizontally and keeps column names visible. The summary covers every row and includes inferred types, missing and distinct counts, and minimum, mean, and maximum for numeric columns. Numeric-looking CSV text counts toward numeric statistics, while distinct counts use the original values.

The **Describe Data selections** section in Data Description updates as you choose the orientation, number of series, row layout, and column assignments. It shows which choices apply to the current layout and which are still open.

Each comparison table shows up to the first five records and reports the total number available. For series in separate rows, the formatted section lists the roles still needed for the preview. You can continue to Configure with the original columns while those roles are unassigned.

The selected tab is local UI state.

In the dashboard row and widget data configuration dialogs, the **Show preview** button next to the close button opens the last preview tab. The preview panel sits beside the settings on wider screens and covers the settings on smaller screens. Use **Hide preview** to return to the full-width settings. **Data Preview** shows the original dataset with search, sortable and resizable columns, and 25 rows per page. **Data Comparison** shows original and formatted rows in separate tables, with the formatted table updating as you change the settings. Each sample table shows up to five rows and the total record count. **Data Description** shows the current layout selections, the original dataset dimensions, and a column summary.

## The choices at a glance

| Data orientation | Series choice   | Follow-up choice    | What COVE does                                                                                     |
| ---------------- | --------------- | ------------------- | -------------------------------------------------------------------------------------------------- |
| Vertical         | One Series      | None                | Leaves the imported rows unchanged.                                                                |
| Vertical         | Multiple Series | Separate columns    | Leaves the imported rows unchanged because the series are already separate columns.                |
| Vertical         | Multiple Series | Separate rows       | Asks which columns mean category, series, and value, then pivots the series into separate columns. |
| Horizontal       | One Series      | None                | Turns numeric columns into rows named `key` and `value`.                                           |
| Horizontal       | Multiple Series | Series column table | Turns numeric columns into rows and pivots series values into separate columns.                    |

The **Series are in separate columns / Series are in separate rows** choice only appears for **Vertical + multiple series**. Horizontal multiple-series data follows one supported pattern: each source row describes a series, so COVE only asks which property identifies that series.

### Example `dataDescription`

The Describe Data controls are saved as fields in `config.dataDescription`. For example, these UI selections:

- Data Orientation: **Vertical**
- Series: **Multiple Series**
- Series values: **Series are in separate rows**
- Series property: `Measure`
- Category/date/geography property: `Year`
- Numeric value properties: `Value`, then `Rate`
- Ignored property: `Notes`

produce:

```json
{
  "dataDescription": {
    "horizontal": false,
    "series": true,
    "singleRow": false,
    "seriesKey": "Measure",
    "xKey": "Year",
    "valueKeysTallSupport": ["Value", "Rate"],
    "ignoredKeys": ["Notes"]
  }
}
```

The UI labels are not stored literally. Instead, `horizontal`, `series`, and `singleRow` capture the three choices, while the remaining fields store the selected source-property names. The transformation combines this description with `config.data` to produce the effective transformed data shape.

## Step 1: Data Orientation

### Vertical

Choose **Vertical - Values go down a column** when the date, category, or map geography is contained in one column and each observation is a row.

```csv
Year,Cases,Region
2023,10,North
2024,12,North
```

Here, `Year` is the category column. The values `2023` and `2024` run vertically down that column.

### Horizontal

Choose **Horizontal - Values go across a row** when the date, category, or geography values are column headings and their observations run across a row.

```csv
Measure,Region,2023,2024
Cases,North,10,12
```

Here, `2023` and `2024` are separate properties in each parsed row. COVE converts those properties into values in a generated `key` column.

## Step 2: “Does your file contain a single series or multiple series?”

A **series** is a measure that may be configured and displayed independently, such as Cases and Deaths.

- Choose **One Series** when the source represents one measure. This saves `dataDescription.series: false`.
- Choose **Multiple Series** when the source represents two or more measures. This saves `dataDescription.series: true`.

This answer concerns the source data, not whether the final visualization will display every available series.

## Vertical data examples

### One series: no transformation

Selections:

- Data Orientation: **Vertical**
- Series: **One Series**

Source CSV:

```csv
Year,Cases,Region
2023,10,North
2024,12,North
```

Equivalent parsed JSON:

```json
[
  { "Year": "2023", "Cases": "10", "Region": "North" },
  { "Year": "2024", "Cases": "12", "Region": "North" }
]
```

Resulting `formattedData` is unchanged:

```json
[
  { "Year": "2023", "Cases": "10", "Region": "North" },
  { "Year": "2024", "Cases": "12", "Region": "North" }
]
```

The later configuration can use `Year` as the category axis, `Cases` as the series, and `Region` as a filter.

### Series are in separate columns

**Series are in separate columns** means one observation row already contains a separate property for every series. In data terminology, this is commonly called a **wide** layout.

Selections:

- Data Orientation: **Vertical**
- Series: **Multiple Series**
- Series values: **Series are in separate columns**

Source CSV:

```csv
Year,Cases,Deaths,Region
2023,10,1,North
2024,12,2,North
```

Resulting `formattedData` is unchanged:

```json
[
  { "Year": "2023", "Cases": "10", "Deaths": "1", "Region": "North" },
  { "Year": "2024", "Cases": "12", "Deaths": "2", "Region": "North" }
]
```

The later configuration sees `Cases` and `Deaths` as separate columns that can be configured as series.

### Series are in separate rows

**Series are in separate rows** means that the series name and its numeric value are stored in separate properties and observations for different series occupy different rows. This is commonly called a **long** or **tall** layout.

Choosing **Series are in separate rows** only identifies the source as needing a long-to-wide transformation. It does not identify the category or perform the transformation by itself. COVE must next know:

- which property names the series;
- which property identifies the category, date, or geography;
- which property contains the value; and
- which properties, if any, should be ignored.

The following dropdowns supply those roles. Together, they turn the long source into the same useful wide shape shown in the separate-columns example.

## How the separate-rows dropdowns define the transformation

The **What does each column represent?** table shows the first imported row’s column names and example values. Each dropdown shows that column’s saved roles. Add or remove one role at a time. Assigning **Series** or **Category** moves that role from its previous column, while **Data Value** selections keep the order in which you add them.

The table writes the same four fields as the original dropdowns. They are `seriesKey`, `xKey`, `valueKeysTallSupport`, and `ignoredKeys`. Descriptions with legacy `valueKey` or `valueKeys` fields continue to open the original dropdown controls and use their original transformation.

Use this source data as a complete example. In developer mode, select **Describe Data: Multiple Rows Example** under **Load Sample Data**, or upload [`describe-data-multiple-rows.csv`](../packages/editor/src/components/DataImport/components/samples/describe-data-multiple-rows.csv).

```csv
Year,Measure,Value,Rate,Region,Notes
2023,Cases,10,4.2,North,Provisional
2023,Deaths,1,0.4,North,Reviewed
2024,Cases,12,4.8,North,Final
2024,Deaths,2,0.8,North,Final
```

The dropdowns offer `Year`, `Measure`, `Value`, `Rate`, `Region`, and `Notes`. A useful set of selections is:

| Dropdown purpose          | Select                 | Why                                                                               |
| ------------------------- | ---------------------- | --------------------------------------------------------------------------------- |
| Identify the series       | `Measure`              | Its values—Cases and Deaths—name the series.                                      |
| Identify the category     | `Year`                 | Its values—2023 and 2024—identify the observations that should become rows.       |
| Identify numeric values   | `Value`, then `Rate`   | They contain two measurements for each Year and Measure combination.              |
| Ignore unused properties  | `Notes`                | Notes are source metadata and should not create separate observations or filters. |
| Preserve other dimensions | Do not select `Region` | Unselected dimensions remain available for grouping and filtering.                |

These dropdowns do not perform separate transformations. They provide different instructions for one transformation:

1. `Measure` supplies the names of the output series columns.
2. `Year` supplies the identity of each output row.
3. `Value` supplies the plain series cells; `Rate` supplies generated `-Rate` cells.
4. `Notes` is removed, while `Region` is preserved.

COVE needs all required selections before it can produce the completed transformed rows. The examples below build that result in the same order.

### Series

This sets `seriesKey`. Its **values** become generated property names in `formattedData`.

Start with these source rows:

```csv
Year,Measure,Value
2023,Cases,10
2023,Deaths,1
```

Select `Measure` because each source row describes either Cases or Deaths. COVE does not perform arithmetic. It reads the text in the selected column and uses that text as a property name:

| Source value in `Measure` | Future output property name |
| ------------------------- | --------------------------- |
| `Cases`                   | `Cases`                     |
| `Deaths`                  | `Deaths`                    |

At this stage, COVE knows that the result needs columns named `Cases` and `Deaths`, but it does not yet know which source property contains the values for those columns. `Measure` itself will not remain a property in the transformed row; its values become property names instead.

Other reasonable series properties could include:

- `Condition`, with values such as Influenza and COVID-19;
- `Sex`, with values such as Female and Male; or
- `Measure`, with values such as Hospitalizations and Deaths.

Choose the property whose repeated values answer: “Which line, bar group, or independently configurable measure does this row belong to?” Do not select a numeric measurement such as `Value` here.

### Category

This sets `xKey`. The selected property remains a column in the result and identifies the observation being grouped.

Start with these source rows:

```csv
Year,Measure,Value
2023,Cases,10
2023,Deaths,1
2024,Cases,12
2024,Deaths,2
```

Select `Year`. COVE now knows that rows with the same year belong to the same output observation, producing one output row for 2023 and another for 2024.

Conceptually, the output rows now have these identities:

```json
[{ "Year": "2023" }, { "Year": "2024" }]
```

The `Cases` and `Deaths` cells have not been filled yet. Rows sharing the same `Year` and other preserved dimensions will be combined; different years remain separate output rows.

Other reasonable category properties could include:

- `Week Ending` or `Date` for a time-based chart;
- `Age Group` for a categorical chart; or
- `State` or `County` for a map.

Choose the property whose values should identify the resulting rows. Do not select the property containing the series names.

### Data Value

Choose **Data Value** for each measurement column to append it to `valueKeysTallSupport`. Use **Remove Data Value** to remove that assignment from the selected column.

The earlier selections established that the output needs:

- columns named `Cases` and `Deaths`, based on `Measure`; and
- rows identified by `Year`.

They did not tell COVE where the actual measurements are stored. The numeric-value selection answers that remaining question. Without it, COVE cannot know whether `Value` contains measurements or is another dimension such as `Region`.

Start with these source rows:

```csv
Year,Measure,Value
2023,Cases,10
2023,Deaths,1
```

Select `Value` because it contains the measurement that should be visualized. COVE reads each source row using all three selections:

| Source row                  | Destination in the 2023 output row |
| --------------------------- | ---------------------------------- |
| `Measure: Cases, Value: 10` | `Cases: 10`                        |
| `Measure: Deaths, Value: 1` | `Deaths: 1`                        |

There is no second copy of the data. This is the step that fills the previously identified output rows and series columns. For 2023, the transformed result is:

```json
{
  "Year": "2023",
  "Cases": "10",
  "Deaths": "1"
}
```

Most datasets need only one selection here. Common value properties include `Count`, `Rate`, `Percent`, `Estimate`, or `Value`.

If the source has more than one measurement column, additional properties can also be selected. For example, selecting `Value` first and `Rate` second would create `Cases`, `Deaths`, `Cases-Rate`, and `Deaths-Rate`. Selection order matters: the first selected value property receives the plain series name, while later selections add `-<value property>`.

Any unselected property other than the category and series properties is preserved as a grouping dimension and can later be treated as a filter, unless it is explicitly ignored.

### Ignore

Choose **Ignore** to add a column to `ignoredKeys`. This excludes it as a grouping dimension. If the column also has an explicit Series, Category, or Data Value assignment, remove that assignment separately to stop using it in that role.

When a standalone chart uses the original source columns because the pivot assignments are incomplete, ignored columns are hidden from the Data Series and Axis choices. They remain visible in Data Preview.

Start with these source rows:

```csv
Year,Measure,Value,Region,Notes
2023,Cases,10,North,Provisional
2023,Deaths,1,North,Reviewed
```

Select `Notes` so Provisional and Reviewed are removed rather than treated as differences between the two rows. Leave `Region` unselected so it is preserved.

The transformed result is:

```json
{
  "Year": "2023",
  "Region": "North",
  "Cases": "10",
  "Deaths": "1"
}
```

`Notes` is absent from the output. `Region` remains available as a grouping or filtering property. Other reasonable ignored properties include a source URL, import timestamp, internal identifier, or display-only note.

Do not ignore a property that should remain available as a filter. For example, leave `Region` unselected when users may need to filter or group by North, South, East, and West.

## Horizontal data examples

### One series: columns become `key` and `value` rows

In developer mode, load **Describe Data: Horizontal Example**, or upload [`describe-data-horizontal.csv`](../packages/editor/src/components/DataImport/components/samples/describe-data-horizontal.csv).

Selections:

- Data Orientation: **Horizontal**
- Series: **One Series**

Source CSV:

```csv
Region,2022,2023,2024
North,8,10,12
```

Resulting `formattedData`:

```json
[
  { "key": "2022", "value": "8", "Region": "North" },
  { "key": "2023", "value": "10", "Region": "North" },
  { "key": "2024", "value": "12", "Region": "North" }
]
```

COVE generates:

- `key` from the numeric property’s name, such as `2023`;
- `value` from that property’s value, such as `10`; and
- copies nonnumeric properties, such as `Region`, onto each generated row.

The later configuration can use `key` as the category/date axis and `value` as the numeric series.

### Multiple series: columns become rows and series become properties

In developer mode, load **Describe Data: Horizontal Multiple Series Example**, or upload [`describe-data-horizontal-multiple-series.csv`](../packages/editor/src/components/DataImport/components/samples/describe-data-horizontal-multiple-series.csv).

Selections:

- Data Orientation: **Horizontal**
- Series: **Multiple Series**
- In the column table, choose **Series** for `Measure`.

Source CSV:

```csv
Measure,Region,2022,2023,2024
Cases,North,8,10,12
Deaths,North,1,1,2
```

Saved description:

```json
{
  "horizontal": true,
  "series": true,
  "seriesKey": "Measure"
}
```

Resulting `formattedData`:

```json
[
  { "key": "2022", "Region": "North", "Cases": "8", "Deaths": "1" },
  { "key": "2023", "Region": "North", "Cases": "10", "Deaths": "1" },
  { "key": "2024", "Region": "North", "Cases": "12", "Deaths": "2" }
]
```

The selected series property is not copied to the result. Instead, its values (`Cases` and `Deaths`) become output property names. The later configuration can use `key` for the category/date axis and the generated `Cases` and `Deaths` properties as series.

## How Horizontal decides which properties to rotate

Horizontal transformation does not provide dropdowns for category/value columns. It infers them from the values in each source row:

- A property whose value can be parsed as a number is treated as an observation to rotate.
- A property whose value cannot be parsed as a number is preserved as a dimension.
- For multiple-series data, the selected `seriesKey` is handled separately.

This means the decision is value-based, not based on the property name or a schema. A heading such as `2023` is rotated because its cell contains `10`, not because the heading looks like a year.

### Current edge cases with that inference

- A blank, suppressed, or other nonnumeric observation may cause that property to be treated as a dimension for that row instead of as a value.
- Strings beginning with a number may be accepted because the current logic uses `parseFloat`-style detection.
- Different rows can classify the same property differently when their values have different formats.
- The generated names `key` and `value` are fixed and may collide with source properties that already use those names.

Use the Data Comparison tab to inspect how COVE classified the imported columns.

## When the transformation is considered complete

The transformation requires these answers before it can produce `formattedData`:

| Shape                                       | Required answers                                                            |
| ------------------------------------------- | --------------------------------------------------------------------------- |
| Vertical, one series                        | `horizontal` and `series`                                                   |
| Vertical, multiple series, separate columns | `horizontal`, `series`, and `singleRow`                                     |
| Vertical, multiple series, separate rows    | The above plus `seriesKey`, `xKey`, and at least one numeric value property |
| Horizontal, one series                      | `horizontal` and `series`                                                   |
| Horizontal, multiple series                 | The above plus `seriesKey`                                                  |

For series in separate rows, you can continue to **Configure your visualization** with some or all roles unassigned. Configure uses the original source columns until the Series, Category, and Data Value roles are assigned. Once those roles produce formatted rows, Configure uses the pivoted columns. Other source columns can stay unassigned.

## Special cases

### Forest Plot

Forest Plot uses a specialized version of Describe Data. The orientation, multiple-series, and row-layout questions are hidden. COVE sets a vertical, multiple-series, Single Row description and shows four dropdowns instead:

| UI dropdown              | Configuration field        |
| ------------------------ | -------------------------- |
| Study ID                 | `xAxis.dataKey`            |
| Estimate field           | `forestPlot.estimateField` |
| Low confidence interval  | `forestPlot.lower`         |
| High confidence interval | `forestPlot.upper`         |

These dropdowns directly assign existing source columns; they do not pivot the data.

### Visualizations that skip Describe Data

Box Plot, Scatter Plot, Sankey, Network, and Dendrogram do not show the standard Describe Data component. They use visualization-specific data handling instead.

### Dashboards

The standard Describe Data questions are not shown in the current dashboard import path. A dashboard can continue once at least one dataset has been added. Dashboard dataset objects support `dataDescription` and `formattedData` for existing or programmatically supplied configurations, but this screen does not currently author those fields per dataset.

## UX observations and improvement questions

The current behavior suggests several areas to consider in future design work:

1. **“Horizontal” and “Vertical” can sound like chart orientation.** Copy such as “categories are in columns” and “categories are in a header row” may describe the data shape more directly.
2. **Explaining the separate-rows pivot requires examples.** The Data Comparison tab shows how series-name values become columns in the formatted data.
3. **Horizontal inference is invisible.** Users cannot explicitly identify the category and value properties, and irregular numeric data can change the inferred result.
4. **The numeric-value control behaves like a multi-select but looks like a dropdown.** Making the multi-select behavior and selection order visible would clarify the generated naming scheme.
5. **Remaining properties silently become dimensions/filter candidates.** A summary such as “Preserved for filtering: Region” could make the result more predictable.
6. **Dropdowns use only the first row’s properties.** Files with inconsistent row schemas may hide properties that occur later.
7. **Success does not explain the result.** “Data configured successfully” confirms completion but does not summarize the generated axis, series, or filter-ready columns.

## Current implementation references

- Describe Data controls and conditional questions: `packages/core/components/managers/DataDesigner.tsx`
- Example tables shown inside the orientation and row-layout cards: `packages/core/templates/dataDesignerTables.jsx`
- Transformation rules: `packages/core/helpers/DataTransform.ts`
- Import state and regeneration of `formattedData`: `packages/editor/src/components/DataImport/components/DataImport.tsx`
- Shared field definitions: `packages/core/types/DataDescription.ts` and `packages/core/CONFIG.md`
