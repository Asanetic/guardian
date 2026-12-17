// Every table that references a server (directly or through a child), children before parents.
// Each "?" takes the server's record_id.
export const linkedDataDeletes = [
  'DELETE FROM db_table_stats WHERE db_instance_id IN (SELECT record_id FROM db_instances WHERE server_id = ?)',
  'DELETE FROM db_instances WHERE server_id = ?',
  'UPDATE db_instances SET replica_server_id = NULL WHERE replica_server_id = ?',
  'DELETE FROM file_changes WHERE server_id = ? OR deployment_id IN (SELECT record_id FROM deployments WHERE server_id = ?)',
  'DELETE FROM deployments WHERE server_id = ?',
  'DELETE FROM switch_actions WHERE from_server_id = ? OR to_server_id = ?',
  'DELETE FROM alerts WHERE server_id = ?',
  'DELETE FROM app_snapshots WHERE server_id = ?',
  'DELETE FROM logs WHERE server_id = ?',
  'DELETE FROM login_events WHERE server_id = ?',
  'DELETE FROM port_events WHERE server_id = ?',
  'DELETE FROM server_checks WHERE server_id = ?',
  'DELETE FROM server_disks WHERE server_id = ?',
  'DELETE FROM server_metrics WHERE server_id = ?',
];
