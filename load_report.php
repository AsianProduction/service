<?php
require_once 'config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    die('Invalid request method');
}

$action = $_POST['action'] ?? '';
$dateFrom = $_POST['date_from'] ?? date('Y-m-01');
$dateTo = $_POST['date_to'] ?? date('Y-m-d');
$reportId = $_POST['report_id'] ?? $GLOBALS['selected_report_id'];

if ($action !== 'load_report') {
    die('Invalid action');
}

if (!isset($GLOBALS['available_reports'][$reportId])) {
    die('<div class="error">Отчет не найден</div>');
}

$config = $GLOBALS['available_reports'][$reportId];

$employeeIds = $config['EMPLOYEE_IDS'];
$projectIds = $config['PROJECT_IDS'];
$projectTypes = $config['PROJECT_TYPES'];

ob_start();
?>
<script>
    const currentReportConfig = <?php echo json_encode($config); ?>;
</script>
<?php
if ($config['REPORT_TYPE'] === 'sysadmin') {
    include_once 'reports/sysadmin/template.html';
    echo '<script src="reports/sysadmin/script.js"></script>';
} elseif ($config['REPORT_TYPE'] === 'development') {
    include_once 'reports/development/template.html';
    echo '<script src="reports/development/script.js"></script>';
}

$output = ob_get_clean();
echo $output;
?>