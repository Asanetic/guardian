'use client';
import { DbwatchtablesSchema } from '../DbwatchtablesSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import DbwatchtablesActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function DbwatchtablesList() {
//   return <SmartGrid moduleActions={DbwatchtablesActions} schema={DbwatchtablesSchema} title="Dbwatchtables" />;
// }PaidInvoicesSchema.label
export default function DbwatchtablesList({
  fixedQuery = {},
  dataOut = {},
  title = DbwatchtablesSchema.label,
  description = `${DbwatchtablesSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = DbwatchtablesActions,
  schema = DbwatchtablesSchema,
  hiddenActions=[],

}) {
  return (
    <GridViewSwitcher
      table={SmartGridClean}
      sheet={ExcelSheetGrid}
      start="table"
      moduleActions={moduleActions}
      schema={schema}
      title={title}
      description={description}
      customProfilePath={customProfilePath}
      fixedQuery={fixedQuery}
      dataOut={dataOut}
      hiddenActions={hiddenActions}
    />
  );
}