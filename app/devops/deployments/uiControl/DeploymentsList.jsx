'use client';
import { DeploymentsSchema } from '../DeploymentsSchema';
import SmartGrid from '../../moduleControl/UiControl/SmartGrid';
import DeploymentsActions from '../logicControl/actionsRegistry';
import SmartGridClean from '../../moduleControl/UiControl/SmartGridClean';
import GridViewSwitcher from '../../moduleControl/UiControl/GridViewSwitcher';
import ExcelSheetGrid from '../../moduleControl/UiControl/SmartGridSheet';

// Thin wrapper only — all real grid logic lives in components/EntityGrid.jsx
// export default function DeploymentsList() {
//   return <SmartGrid moduleActions={DeploymentsActions} schema={DeploymentsSchema} title="Deployments" />;
// }PaidInvoicesSchema.label
export default function DeploymentsList({
  fixedQuery = {},
  dataOut = {},
  title = DeploymentsSchema.label,
  description = `${DeploymentsSchema.label} list`,
  customProfilePath = './profile',
  moduleActions = DeploymentsActions,
  schema = DeploymentsSchema,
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