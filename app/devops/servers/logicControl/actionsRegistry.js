/**
 * Register real behavior here, once per action key. Both grid rowLinks
 * AND profile-level buttons (schema.profileActions) route through this
 * SAME registry — one place to add new behavior, works everywhere.
 *
 * Every registered function receives ONE ctx object instead of a fixed
 * list of positional args — see actionRegistryDocs.md (same folder) for
 * the full ctx field list and worked examples for every action shape
 * used elsewhere in this app (cross-module popups, preset create forms,
 * quick-edit modals, grid-toolbar smart filters, sending messages, etc).
 * Copy the block that matches what you're building from there.
 *
 * NOTE: "delete" and "clone" are intercepted directly by
 * useEntityFormController before they ever reach this registry — don't
 * register functions under those two keys, they will never fire.
 */

// <auto-relations:imports>
import React from 'react';
import { MosyCard } from "../../../components/MosyCard";
import ViewAllLink from "../../../components/ViewAllLink";
import { openEntityCreateModal, buildPresetFromRow } from "../../moduleControl/UiControl/EntityCreateModal";
import AlertsProfile from "../../alerts/uiControl/AlertsProfile";
import AppsnapshotsProfile from "../../appsnapshots/uiControl/AppsnapshotsProfile";
import DbinstancesProfile from "../../dbinstances/uiControl/DbinstancesProfile";
import DeploymentsProfile from "../../deployments/uiControl/DeploymentsProfile";
import FilechangesProfile from "../../filechanges/uiControl/FilechangesProfile";
import LogineventsProfile from "../../loginevents/uiControl/LogineventsProfile";
import LogsProfile from "../../logs/uiControl/LogsProfile";
import PorteventsProfile from "../../portevents/uiControl/PorteventsProfile";
import ServerchecksProfile from "../../serverchecks/uiControl/ServerchecksProfile";
import ServerdisksProfile from "../../serverdisks/uiControl/ServerdisksProfile";
import ServermetricsProfile from "../../servermetrics/uiControl/ServermetricsProfile";
import SwitchactionsProfile from "../../switchactions/uiControl/SwitchactionsProfile";
import { openSmartDateFilter } from "../../moduleControl/UiControl/smartFilterActions";
import { openSmartTagFilter } from "../../moduleControl/UiControl/smartFilterActions";
import { AlertsSchema } from "../../alerts/AlertsSchema";
import { AppsnapshotsSchema } from "../../appsnapshots/AppsnapshotsSchema";
import { DbinstancesSchema } from "../../dbinstances/DbinstancesSchema";
import { DeploymentsSchema } from "../../deployments/DeploymentsSchema";
import { FilechangesSchema } from "../../filechanges/FilechangesSchema";
import { LogineventsSchema } from "../../loginevents/LogineventsSchema";
import { LogsSchema } from "../../logs/LogsSchema";
import { PorteventsSchema } from "../../portevents/PorteventsSchema";
import { ServerchecksSchema } from "../../serverchecks/ServerchecksSchema";
import { ServerdisksSchema } from "../../serverdisks/ServerdisksSchema";
import { ServermetricsSchema } from "../../servermetrics/ServermetricsSchema";
import { SwitchactionsSchema } from "../../switchactions/SwitchactionsSchema";
// </auto-relations:imports>


const ServersActions = {
  // Bound by gridOptions.checkFunction in schema.js. Fires with every row
  // the user ticked in the grid's checkbox column. Swap the display-name
  // fallback chain for whatever field this module's rows actually have.
  gridCheckBoxAction: async ({ rows }) => {
    const displayName = (row) => row?.title || row?.name || row?.record_id || 'record';
    alert(`${rows.length} record(s) selected: ${rows.map(displayName).join(', ')}`);
  },

  // Add more as needed — see actionRegistryDocs.md for patterns to copy.
  // Every one of them gets whatever's on ctx: { rows, schema, router,
  // refresh, create, update, remove, filter, setFilterValue,
  // setAdvancedQuery, setDateRange, applyFilter, clearFilterValue }.

  // <auto-relations:actions>
  add_servers_alerts: ({ rows, refresh }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const fk = AlertsSchema.fields?.find((f) => f.key === 'server_id');
    openEntityCreateModal({
      ProfileComponent: AlertsProfile,
      schema: AlertsSchema,
      title: `New Alert — ${row.name || row.record_id}`,
      presetValues: {
        ...buildPresetFromRow(row, [
          { sourceKey: 'record_id', destKey: 'server_id', destSchema: AlertsSchema, labelValue: row.name },
        ]),
      },
      lockedFields: ['server_id', fk?.labelKey].filter(Boolean), // mapped from the row: not shown, not editable, still saved
      onSaved: refresh,
    });
  },

  add_servers_appsnapshots: ({ rows, refresh }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const fk = AppsnapshotsSchema.fields?.find((f) => f.key === 'server_id');
    openEntityCreateModal({
      ProfileComponent: AppsnapshotsProfile,
      schema: AppsnapshotsSchema,
      title: `New App snapshot — ${row.name || row.record_id}`,
      presetValues: {
        ...buildPresetFromRow(row, [
          { sourceKey: 'record_id', destKey: 'server_id', destSchema: AppsnapshotsSchema, labelValue: row.name },
        ]),
      },
      lockedFields: ['server_id', fk?.labelKey].filter(Boolean), // mapped from the row: not shown, not editable, still saved
      onSaved: refresh,
    });
  },

  add_servers_dbinstances: ({ rows, refresh }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const fk = DbinstancesSchema.fields?.find((f) => f.key === 'server_id');
    openEntityCreateModal({
      ProfileComponent: DbinstancesProfile,
      schema: DbinstancesSchema,
      title: `New Db instance — ${row.name || row.record_id}`,
      presetValues: {
        ...buildPresetFromRow(row, [
          { sourceKey: 'record_id', destKey: 'server_id', destSchema: DbinstancesSchema, labelValue: row.name },
        ]),
      },
      lockedFields: ['server_id', fk?.labelKey].filter(Boolean), // mapped from the row: not shown, not editable, still saved
      onSaved: refresh,
    });
  },

  add_servers_deployments: ({ rows, refresh }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const fk = DeploymentsSchema.fields?.find((f) => f.key === 'server_id');
    openEntityCreateModal({
      ProfileComponent: DeploymentsProfile,
      schema: DeploymentsSchema,
      title: `New Deployment — ${row.name || row.record_id}`,
      presetValues: {
        ...buildPresetFromRow(row, [
          { sourceKey: 'record_id', destKey: 'server_id', destSchema: DeploymentsSchema, labelValue: row.name },
        ]),
      },
      lockedFields: ['server_id', fk?.labelKey].filter(Boolean), // mapped from the row: not shown, not editable, still saved
      onSaved: refresh,
    });
  },

  add_servers_filechanges: ({ rows, refresh }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const fk = FilechangesSchema.fields?.find((f) => f.key === 'server_id');
    openEntityCreateModal({
      ProfileComponent: FilechangesProfile,
      schema: FilechangesSchema,
      title: `New File change — ${row.name || row.record_id}`,
      presetValues: {
        ...buildPresetFromRow(row, [
          { sourceKey: 'record_id', destKey: 'server_id', destSchema: FilechangesSchema, labelValue: row.name },
        ]),
      },
      lockedFields: ['server_id', fk?.labelKey].filter(Boolean), // mapped from the row: not shown, not editable, still saved
      onSaved: refresh,
    });
  },

  add_servers_loginevents: ({ rows, refresh }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const fk = LogineventsSchema.fields?.find((f) => f.key === 'server_id');
    openEntityCreateModal({
      ProfileComponent: LogineventsProfile,
      schema: LogineventsSchema,
      title: `New Login event — ${row.name || row.record_id}`,
      presetValues: {
        ...buildPresetFromRow(row, [
          { sourceKey: 'record_id', destKey: 'server_id', destSchema: LogineventsSchema, labelValue: row.name },
        ]),
      },
      lockedFields: ['server_id', fk?.labelKey].filter(Boolean), // mapped from the row: not shown, not editable, still saved
      onSaved: refresh,
    });
  },

  add_servers_logs: ({ rows, refresh }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const fk = LogsSchema.fields?.find((f) => f.key === 'server_id');
    openEntityCreateModal({
      ProfileComponent: LogsProfile,
      schema: LogsSchema,
      title: `New Log — ${row.name || row.record_id}`,
      presetValues: {
        ...buildPresetFromRow(row, [
          { sourceKey: 'record_id', destKey: 'server_id', destSchema: LogsSchema, labelValue: row.name },
        ]),
      },
      lockedFields: ['server_id', fk?.labelKey].filter(Boolean), // mapped from the row: not shown, not editable, still saved
      onSaved: refresh,
    });
  },

  add_servers_portevents: ({ rows, refresh }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const fk = PorteventsSchema.fields?.find((f) => f.key === 'server_id');
    openEntityCreateModal({
      ProfileComponent: PorteventsProfile,
      schema: PorteventsSchema,
      title: `New Port event — ${row.name || row.record_id}`,
      presetValues: {
        ...buildPresetFromRow(row, [
          { sourceKey: 'record_id', destKey: 'server_id', destSchema: PorteventsSchema, labelValue: row.name },
        ]),
      },
      lockedFields: ['server_id', fk?.labelKey].filter(Boolean), // mapped from the row: not shown, not editable, still saved
      onSaved: refresh,
    });
  },

  add_servers_serverchecks: ({ rows, refresh }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const fk = ServerchecksSchema.fields?.find((f) => f.key === 'server_id');
    openEntityCreateModal({
      ProfileComponent: ServerchecksProfile,
      schema: ServerchecksSchema,
      title: `New Server check — ${row.name || row.record_id}`,
      presetValues: {
        ...buildPresetFromRow(row, [
          { sourceKey: 'record_id', destKey: 'server_id', destSchema: ServerchecksSchema, labelValue: row.name },
        ]),
      },
      lockedFields: ['server_id', fk?.labelKey].filter(Boolean), // mapped from the row: not shown, not editable, still saved
      onSaved: refresh,
    });
  },

  add_servers_serverdisks: ({ rows, refresh }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const fk = ServerdisksSchema.fields?.find((f) => f.key === 'server_id');
    openEntityCreateModal({
      ProfileComponent: ServerdisksProfile,
      schema: ServerdisksSchema,
      title: `New Server disk — ${row.name || row.record_id}`,
      presetValues: {
        ...buildPresetFromRow(row, [
          { sourceKey: 'record_id', destKey: 'server_id', destSchema: ServerdisksSchema, labelValue: row.name },
        ]),
      },
      lockedFields: ['server_id', fk?.labelKey].filter(Boolean), // mapped from the row: not shown, not editable, still saved
      onSaved: refresh,
    });
  },

  add_servers_servermetrics: ({ rows, refresh }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const fk = ServermetricsSchema.fields?.find((f) => f.key === 'server_id');
    openEntityCreateModal({
      ProfileComponent: ServermetricsProfile,
      schema: ServermetricsSchema,
      title: `New Server metric — ${row.name || row.record_id}`,
      presetValues: {
        ...buildPresetFromRow(row, [
          { sourceKey: 'record_id', destKey: 'server_id', destSchema: ServermetricsSchema, labelValue: row.name },
        ]),
      },
      lockedFields: ['server_id', fk?.labelKey].filter(Boolean), // mapped from the row: not shown, not editable, still saved
      onSaved: refresh,
    });
  },

  add_servers_switchactions_from_server_id: ({ rows, refresh }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const fk = SwitchactionsSchema.fields?.find((f) => f.key === 'from_server_id');
    openEntityCreateModal({
      ProfileComponent: SwitchactionsProfile,
      schema: SwitchactionsSchema,
      title: `New Switch action — ${row.name || row.record_id}`,
      presetValues: {
        ...buildPresetFromRow(row, [
          { sourceKey: 'record_id', destKey: 'from_server_id', destSchema: SwitchactionsSchema, labelValue: row.name },
        ]),
      },
      lockedFields: ['from_server_id', fk?.labelKey].filter(Boolean), // mapped from the row: not shown, not editable, still saved
      onSaved: refresh,
    });
  },

  add_servers_switchactions_to_server_id: ({ rows, refresh }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const fk = SwitchactionsSchema.fields?.find((f) => f.key === 'to_server_id');
    openEntityCreateModal({
      ProfileComponent: SwitchactionsProfile,
      schema: SwitchactionsSchema,
      title: `New Switch action — ${row.name || row.record_id}`,
      presetValues: {
        ...buildPresetFromRow(row, [
          { sourceKey: 'record_id', destKey: 'to_server_id', destSchema: SwitchactionsSchema, labelValue: row.name },
        ]),
      },
      lockedFields: ['to_server_id', fk?.labelKey].filter(Boolean), // mapped from the row: not shown, not editable, still saved
      onSaved: refresh,
    });
  },

  filter_servers_last_seen_at: (ctx) => openSmartDateFilter(ctx, {
    title: 'Filter by last seen at',
    columnKey: 'last_seen_at',
    inputType: 'datetime-local',
    combine: true,
  }),

  filter_servers_role: (ctx) => openSmartTagFilter(ctx, {
    title: 'Filter by role',
    columnKey: 'role',
    combine: true,
  }),

  filter_servers_status: (ctx) => openSmartTagFilter(ctx, {
    title: 'Filter by status',
    columnKey: 'status',
    combine: true,
  }),

  view_servers_alerts: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const { default: AlertsList } = await import('../../alerts/uiControl/AlertsList');
    const fixedQuery = { serverId: btoa(row.record_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/alerts/list?${new URLSearchParams({ alerts_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(AlertsList, {
        customProfilePath: '../alerts/profile',
        title: `Alerts — ${row.name || row.record_id}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },

  view_servers_appsnapshots: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const { default: AppsnapshotsList } = await import('../../appsnapshots/uiControl/AppsnapshotsList');
    const fixedQuery = { serverId: btoa(row.record_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/appsnapshots/list?${new URLSearchParams({ app_snapshots_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(AppsnapshotsList, {
        customProfilePath: '../appsnapshots/profile',
        title: `App snapshots — ${row.name || row.record_id}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },

  view_servers_dbinstances: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const { default: DbinstancesList } = await import('../../dbinstances/uiControl/DbinstancesList');
    const fixedQuery = { serverId: btoa(row.record_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/dbinstances/list?${new URLSearchParams({ db_instances_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(DbinstancesList, {
        customProfilePath: '../dbinstances/profile',
        title: `Db instances — ${row.name || row.record_id}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },

  view_servers_deployments: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const { default: DeploymentsList } = await import('../../deployments/uiControl/DeploymentsList');
    const fixedQuery = { serverId: btoa(row.record_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/deployments/list?${new URLSearchParams({ deployments_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(DeploymentsList, {
        customProfilePath: '../deployments/profile',
        title: `Deployments — ${row.name || row.record_id}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },

  view_servers_filechanges: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const { default: FilechangesList } = await import('../../filechanges/uiControl/FilechangesList');
    const fixedQuery = { serverId: btoa(row.record_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/filechanges/list?${new URLSearchParams({ file_changes_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(FilechangesList, {
        customProfilePath: '../filechanges/profile',
        title: `File changes — ${row.name || row.record_id}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },

  view_servers_loginevents: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const { default: LogineventsList } = await import('../../loginevents/uiControl/LogineventsList');
    const fixedQuery = { serverId: btoa(row.record_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/loginevents/list?${new URLSearchParams({ login_events_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(LogineventsList, {
        customProfilePath: '../loginevents/profile',
        title: `Login events — ${row.name || row.record_id}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },

  view_servers_logs: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const { default: LogsList } = await import('../../logs/uiControl/LogsList');
    const fixedQuery = { serverId: btoa(row.record_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/logs/list?${new URLSearchParams({ logs_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(LogsList, {
        customProfilePath: '../logs/profile',
        title: `Logs — ${row.name || row.record_id}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },

  view_servers_portevents: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const { default: PorteventsList } = await import('../../portevents/uiControl/PorteventsList');
    const fixedQuery = { serverId: btoa(row.record_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/portevents/list?${new URLSearchParams({ port_events_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(PorteventsList, {
        customProfilePath: '../portevents/profile',
        title: `Port events — ${row.name || row.record_id}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },

  view_servers_serverchecks: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const { default: ServerchecksList } = await import('../../serverchecks/uiControl/ServerchecksList');
    const fixedQuery = { serverId: btoa(row.record_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/serverchecks/list?${new URLSearchParams({ server_checks_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(ServerchecksList, {
        customProfilePath: '../serverchecks/profile',
        title: `Server checks — ${row.name || row.record_id}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },

  view_servers_serverdisks: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const { default: ServerdisksList } = await import('../../serverdisks/uiControl/ServerdisksList');
    const fixedQuery = { serverId: btoa(row.record_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/serverdisks/list?${new URLSearchParams({ server_disks_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(ServerdisksList, {
        customProfilePath: '../serverdisks/profile',
        title: `Server disks — ${row.name || row.record_id}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },

  view_servers_servermetrics: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const { default: ServermetricsList } = await import('../../servermetrics/uiControl/ServermetricsList');
    const fixedQuery = { serverId: btoa(row.record_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/servermetrics/list?${new URLSearchParams({ server_metrics_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(ServermetricsList, {
        customProfilePath: '../servermetrics/profile',
        title: `Server metrics — ${row.name || row.record_id}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },

  view_servers_switchactions_from_server_id: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const { default: SwitchactionsList } = await import('../../switchactions/uiControl/SwitchactionsList');
    const fixedQuery = { fromServerId: btoa(row.record_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/switchactions/list?${new URLSearchParams({ switch_actions_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(SwitchactionsList, {
        customProfilePath: '../switchactions/profile',
        title: `Switch actions — ${row.name || row.record_id}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },

  view_servers_switchactions_to_server_id: async ({ rows, router }) => {
    const row = rows?.[0];
    if (!row?.record_id) return;
    const { default: SwitchactionsList } = await import('../../switchactions/uiControl/SwitchactionsList');
    const fixedQuery = { toServerId: btoa(row.record_id) };
    // "View more" link: the list page reads <entity>_mosyfilter through MosySecureFilterEngine
    // (value = base64 of "key=<base64 value>&..."), the same format as multiGridRows links.
    const href = `/devops/switchactions/list?${new URLSearchParams({ switch_actions_mosyfilter: btoa(new URLSearchParams(fixedQuery).toString()) })}`;
    MosyCard('', React.createElement(React.Fragment, null,
      React.createElement(SwitchactionsList, {
        customProfilePath: '../switchactions/profile',
        title: `Switch actions — ${row.name || row.record_id}`,
        fixedQuery,
        hiddenActions: ['new'],
      }),
      React.createElement(ViewAllLink, { href, label: 'View more', onNavigate: router ? (url) => router.push(url) : undefined }),
    ), true, 'modal4', 'mosycard_wide');
  },
  // </auto-relations:actions>
};


export default ServersActions
