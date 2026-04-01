
<?php
require_once 'config.php';
?>
<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?php echo REPORT_TYPE === 'sysadmin' ? 'Отчёт сисадминов' : 'Отчёт разработки'; ?></title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.1.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <style>
        body { background-color: #f8f9fa; padding: 20px; }
        .header { background: linear-gradient(135deg, #6a11cb 0%, #2575fc 100%); color: white; padding: 30px; border-radius: 10px; margin-bottom: 30px; }
        .card { border: none; border-radius: 10px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); margin-bottom: 20px; }
        .employee-card { background: white; border-radius: 10px; padding: 20px; margin-bottom: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
        .employee-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; }
        .employee-name { font-size: 18px; font-weight: bold; color: #333; }
        .detail-btn { background: #007bff; color: white; border: none; padding: 8px 16px; border-radius: 5px; cursor: pointer; }
        .detail-btn:hover { background: #0056b3; }
        .chart-container { position: relative; width: 150px; height: 150px; margin: 0 auto; }
        .chart-overlay { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); text-align: center; }
        .chart-main-value { font-size: 24px; font-weight: bold; color: #007bff; }
        .chart-main-label { font-size: 12px; color: #666; }
        .stats-details { display: flex; justify-content: space-around; margin: 15px 0; }
        .stat-detail { text-align: center; }
        .stat-detail-value { font-size: 18px; font-weight: bold; color: #333; }
        .stat-detail-label { font-size: 12px; color: #666; }
        .time-logs { background: #f8f9fa; padding: 15px; border-radius: 8px; margin-top: 15px; }
        .time-log-item { padding: 8px; border-bottom: 1px solid #dee2e6; }
        .time-log-item:last-child { border-bottom: none; }
        .task-title-clickable { color: #007bff; cursor: pointer; text-decoration: underline; }
        .task-title-clickable:hover { color: #0056b3; }
        .loading { text-align: center; padding: 40px; }
        .spinner { width: 3rem; height: 3rem; }
        .error { color: #dc3545; padding: 10px; background: #f8d7da; border-radius: 5px; margin: 10px 0; }
        .success { color: #28a745; padding: 10px; background: #d4edda; border-radius: 5px; margin: 10px 0; }
        .back-btn { background: #6c757d; color: white; border: none; padding: 8px 16px; border-radius: 5px; cursor: pointer; margin-bottom: 20px; }
        .back-btn:hover { background: #545b62; }
        .tasks-summary { background: white; padding: 20px; border-radius: 10px; margin-bottom: 20px; display: flex; justify-content: space-around; }
        .monthly-chart-section { background: white; padding: 20px; border-radius: 10px; margin-bottom: 20px; }
        .chart-container-large { height: 400px; position: relative; }
        .tasks-table-container { background: white; padding: 20px; border-radius: 10px; }
        .tasks-split-table { width: 100%; border-collapse: separate; border-spacing: 20px; }
        .tasks-column { background: #f8f9fa; padding: 15px; border-radius: 8px; }
        .tasks-list { max-height: 500px; overflow-y: auto; }
        .task-item { background: white; padding: 12px; margin-bottom: 10px; border-radius: 5px; border-left: 4px solid #007bff; cursor: pointer; transition: transform 0.2s; }
        .task-item:hover { transform: translateX(5px); background-color: #f8f9fa; }
        .task-title { font-weight: bold; margin-bottom: 5px; color: #333; }
        .task-meta { display: flex; flex-wrap: wrap; gap: 10px; font-size: 12px; color: #666; }
        .task-time { color: #28a745; font-weight: bold; }
        .status-badge { background: #ffc107; color: #333; padding: 2px 6px; border-radius: 3px; font-size: 11px; }
        .status-badge.completed { background: #28a745; color: white; }
        .status-badge.completed-on-time { background: #17a2b8; color: white; }
        .status-badge.completed-late { background: #fd7e14; color: white; }
        .status-badge.overdue { background: #dc3545; color: white; }
        .status-badge.active { background: #007bff; color: white; }
        .task-description { margin-top: 8px; font-size: 13px; color: #555; }
        .publish-form { background: white; padding: 20px; border-radius: 10px; margin-bottom: 20px; display: none; }
        .publish-status { display: none; padding: 15px; border-radius: 5px; margin: 10px 0; }
        .statistics-container { background: white; padding: 20px; border-radius: 10px; margin-bottom: 20px; }
        .statistics-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 15px; }
        .statistic-item { background: #f8f9fa; padding: 15px; border-radius: 8px; text-align: center; }
        .statistic-value { font-size: 24px; font-weight: bold; color: #007bff; }
        .statistic-label { font-size: 14px; color: #666; margin-top: 5px; }
        .no-tasks { text-align: center; padding: 40px; color: #666; }
        .empty { text-align: center; color: #999; font-style: italic; }
        .controls { background: white; padding: 20px; border-radius: 10px; margin-bottom: 20px; }
        .date-inputs { display: flex; gap: 10px; margin-bottom: 15px; align-items: center; flex-wrap: wrap; }
        .btn-primary { background: #007bff; border: none; padding: 10px 20px; border-radius: 5px; color: white; cursor: pointer; font-weight: 500; }
        .btn-primary:hover { background: #0056b3; }
        .btn-secondary { background: #6c757d; border: none; padding: 10px 20px; border-radius: 5px; color: white; cursor: pointer; }
        .btn-secondary:hover { background: #545b62; }
        .employees-container { display: grid; grid-template-columns: repeat(auto-fill, minmax(350px, 1fr)); gap: 20px; }
        
        /* Стили для сисадминов */
        .employee-stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 15px; margin: 20px 0; }
        .employee-stat { background: #f8f9fa; padding: 15px; border-radius: 8px; text-align: center; }
        .employee-stat-value { font-size: 22px; font-weight: bold; }
        .employee-stat-label { font-size: 12px; color: #666; margin-top: 5px; }
        .task-group { margin-bottom: 30px; }
        .task-group h4 { margin-bottom: 15px; color: #495057; border-bottom: 2px solid #007bff; padding-bottom: 5px; }
        .tasks-container { margin-top: 20px; }
        
        /* Адаптивность */
        @media (max-width: 768px) {
            .date-inputs { flex-direction: column; align-items: stretch; }
            .date-inputs input, .date-inputs button { width: 100%; margin-bottom: 10px; }
            .employees-container { grid-template-columns: 1fr; }
            .tasks-split-table { border-spacing: 0; }
            .tasks-split-table td { display: block; width: 100%; margin-bottom: 20px; }
            .statistics-grid, .employee-stats-grid { grid-template-columns: repeat(2, 1fr); }
        }
        
        @media (max-width: 480px) {
            .statistics-grid, .employee-stats-grid { grid-template-columns: 1fr; }
            .stats-details { flex-direction: column; gap: 10px; }
            .stat-detail { text-align: left; padding: 10px; background: #f8f9fa; border-radius: 5px; }
        }
        
        /* Стили для разработки */
        .iteration-badge { background-color: #dc3545; color: white; padding: 2px 6px; border-radius: 3px; font-size: 12px; margin-left: 10px; }
        
        /* Общие утилиты */
        .mt-3 { margin-top: 1rem; }
        .mb-3 { margin-bottom: 1rem; }
        .text-center { text-align: center; }
        .d-none { display: none; }
        .d-block { display: block; }
    </style>
</head>
<body>
    <?php include_once REPORT_DIR . 'template.html'; ?>
    
    <script src="<?php echo REPORT_DIR; ?>script.js"></script>
</body>
</html>
