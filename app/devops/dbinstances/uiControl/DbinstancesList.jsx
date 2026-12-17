'use client';
import { DbinstancesSchema } from '../DbinstancesSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import DbinstancesActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function DbinstancesList() {
//   return <SmartGrid moduleActions={DbinstancesActions} schema={DbinstancesSchema} title="Dbinstances" />;
// }PaidInvoicesSchema.label
export default function DbinstancesList({
  fixedQuery = {},
  dataOut = {},
  title = DbinstancesSchema.label,
  description = `${DbinstancesSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = DbinstancesActions,
  schema = DbinstancesSchema,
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