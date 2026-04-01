<?php
require_once 'config.php';
header('Content-Type: application/json');

$logFile = __DIR__ . '/debug_log.txt';
$timestamp = date('Y-m-d H:i:s');

function debugLog($message, $data = null) {
    global $logFile, $timestamp;
    $logMessage = "[$timestamp] $message";
    if ($data !== null) {
        $logMessage .= "\n" . print_r($data, true);
    }
    file_put_contents($logFile, $logMessage . "\n\n", FILE_APPEND);
}

$input = json_decode(file_get_contents('php://input'), true);
if (json_last_error() !== JSON_ERROR_NONE) {
    echo json_encode(['success' => false, 'error' => 'Invalid JSON input']);
    exit;
}

$dateFrom = $input['dateFrom'] ?? DEFAULT_DATE_FROM;
$dateTo = $input['dateTo'] ?? DEFAULT_DATE_TO;
$employeeId = $input['employeeId'] ?? null;

debugLog("=== НОВЫЙ ЗАПРОС ===", [
    'action' => $input['action'] ?? 'default',
    'dateFrom' => $dateFrom,
    'dateTo' => $dateTo,
    'employeeId' => $employeeId,
    'EMPLOYEE_IDS' => EMPLOYEE_IDS,
    'PROJECT_IDS' => PROJECT_IDS,
    'PROJECT_TYPES' => PROJECT_TYPES
]);

function getAllTasksWithPagination($filter, $select = ['ID']) {
    debugLog("getAllTasksWithPagination filter:", $filter);
    
    $allTasks = [];
    $start = 0;
    
    do {
        $tasks = callBitrix24API('tasks.task.list', [
            'filter' => $filter,
            'select' => $select,
            'order' => ['ID' => 'ASC'],
            'start' => $start
        ]);

        debugLog("Batch result (start=$start):", isset($tasks['result']['tasks']) ? count($tasks['result']['tasks']) . ' tasks' : 'no tasks');

        if (isset($tasks['result']['tasks']) && is_array($tasks['result']['tasks'])) {
            $allTasks = array_merge($allTasks, $tasks['result']['tasks']);
            
            if (count($tasks['result']['tasks']) < 50) {
                break;
            }
            
            $start += 50;
        } else {
            break;
        }
        
        if ($start > 1000) {
            break;
        }
        
    } while (true);

    debugLog("Total tasks found:", count($allTasks));
    return $allTasks;
}

function getTasksStatistics($dateFrom, $dateTo) {
    debugLog("getTasksStatistics called with dates", [$dateFrom, $dateTo]);
    
    $statistics = [];
    $projectTypes = PROJECT_TYPES;
    
    foreach ($projectTypes as $type => $projects) {
        if (empty($projects)) continue;
        
        debugLog("Processing project type $type", $projects);
        
        $receivedTasks = getAllTasksWithPagination([
            'GROUP_ID' => $projects,
            '>=CREATED_DATE' => $dateFrom . ' 00:00:00',
            '<=CREATED_DATE' => $dateTo . ' 23:59:59'
        ], ['ID', 'TITLE', 'CREATED_DATE']);

        $completedTasks = getAllTasksWithPagination([
            'GROUP_ID' => $projects,
            'STATUS' => [4, 5],
            '>=CLOSED_DATE' => $dateFrom . ' 00:00:00',
            '<=CLOSED_DATE' => $dateTo . ' 23:59:59'
        ], ['ID', 'TITLE', 'STATUS', 'CLOSED_DATE']);

        $statistics[$type . 'Received'] = count($receivedTasks);
        $statistics[$type . 'Completed'] = count($completedTasks);
        
        debugLog("Stats for $type", [$statistics[$type . 'Received'], $statistics[$type . 'Completed']]);
    }

    debugLog("Final statistics", $statistics);
    return $statistics;
}

function getAllRelevantTasks($employeeId, $dateFrom, $dateTo) {
    debugLog("getAllRelevantTasks for employee $employeeId", [$dateFrom, $dateTo]);
    
    $allTasks = [];
    $processedTaskIds = [];

    $timeData = getAllTimeEntriesForPeriod($employeeId, $dateFrom, $dateTo);
    $taskTimeMap = $timeData['taskTimeMap'];
    $timeEntryTaskIds = $timeData['processedTaskIds'];
    
    debugLog("Time entries found", count($timeEntryTaskIds));
    debugLog("Task time map sample", array_slice($taskTimeMap, 0, 5));

    if (!empty($timeEntryTaskIds)) {
        $tasksFromTimeEntries = getTaskDetails($timeEntryTaskIds);
        debugLog("Tasks from time entries", count($tasksFromTimeEntries));
        $allTasks = array_merge($allTasks, $tasksFromTimeEntries);
        $processedTaskIds = array_merge($processedTaskIds, $timeEntryTaskIds);
    }

    $additionalFilters = [
        ['RESPONSIBLE_ID' => $employeeId, '>=CREATED_DATE' => $dateFrom, '<=CREATED_DATE' => $dateTo],
        ['RESPONSIBLE_ID' => $employeeId, '>=CLOSED_DATE' => $dateFrom, '<=CLOSED_DATE' => $dateTo],
        ['ACCOMPLICE' => $employeeId, '>=CREATED_DATE' => $dateFrom, '<=CREATED_DATE' => $dateTo],
        ['ACCOMPLICE' => $employeeId, '>=CLOSED_DATE' => $dateFrom, '<=CLOSED_DATE' => $dateTo]
    ];

    foreach ($additionalFilters as $filterIndex => $filter) {
        debugLog("Processing filter $filterIndex", $filter);
        
        $tasks = callBitrix24API('tasks.task.list', [
            'filter' => $filter,
            'select' => ['ID', 'TITLE', 'CREATED_DATE', 'STATUS', 'CLOSED_DATE', 'DESCRIPTION', 'RESPONSIBLE_ID']
        ]);

        if (isset($tasks['result']['tasks'])) {
            debugLog("Found tasks with filter $filterIndex", count($tasks['result']['tasks']));
            foreach ($tasks['result']['tasks'] as $task) {
                if (!in_array($task['id'], $processedTaskIds)) {
                    $allTasks[] = $task;
                    $processedTaskIds[] = $task['id'];

                    if (!isset($taskTimeMap[$task['id']])) {
                        $taskTimeMap[$task['id']] = 0;
                    }
                }
            }
        } else {
            debugLog("No tasks found with filter $filterIndex");
        }
    }

    debugLog("Total tasks found for employee $employeeId", count($allTasks));
    
    $taskIterationsMap = [];

    foreach ($allTasks as &$task) {
        $taskId = $task['id'];
        $task['TIME_MINUTES'] = $taskTimeMap[$taskId] ?? 0;
        $task['TIME_HOURS'] = round(($taskTimeMap[$taskId] ?? 0) / 60, 1);

        if ($task['TIME_MINUTES'] > 0) {
            $iterations = countTaskIterations($taskId, $employeeId, $dateFrom, $dateTo);
            $taskIterationsMap[$taskId] = $iterations;
            $task['ITERATIONS'] = $iterations;
        } else {
            $task['ITERATIONS'] = 0;
        }
    }

    return $allTasks;
}

function getTaskDetails($taskIds) {
    debugLog("getTaskDetails for", count($taskIds) . " task IDs");
    
    $allTasks = [];
    $chunkedTaskIds = array_chunk($taskIds, 50);

    foreach ($chunkedTaskIds as $chunkIndex => $taskIdChunk) {
        $filter = ['ID' => $taskIdChunk];

        $tasks = callBitrix24API('tasks.task.list', [
            'filter' => $filter,
            'select' => ['ID', 'TITLE', 'CREATED_DATE', 'STATUS', 'CLOSED_DATE', 'DESCRIPTION', 'RESPONSIBLE_ID']
        ]);

        if (isset($tasks['result']['tasks'])) {
            $allTasks = array_merge($allTasks, $tasks['result']['tasks']);
            debugLog("Chunk $chunkIndex tasks", count($tasks['result']['tasks']));
        }
    }

    debugLog("Total task details retrieved", count($allTasks));
    return $allTasks;
}

function getAllTimeEntriesForPeriod($employeeId, $dateFrom, $dateTo) {
    debugLog("getAllTimeEntriesForPeriod for employee $employeeId", [$dateFrom, $dateTo]);
    
    $timeEntries = callBitrix24API('task.elapseditem.getlist', [
        'ORDER' => ['ID' => 'DESC'],
        'FILTER' => [
            '>=CREATED_DATE' => $dateFrom . ' 00:00:00',
            '<=CREATED_DATE' => $dateTo . ' 23:59:59',
            'USER_ID' => $employeeId
        ],
        'SELECT' => [
            'ID',
            'TASK_ID',
            'USER_ID',
            'MINUTES',
            'SECONDS',
            'CREATED_DATE',
            'DATE_START',
            'DATE_STOP',
            'COMMENT_TEXT'
        ]
    ]);

    $taskTimeMap = [];
    $processedTaskIds = [];

    if (isset($timeEntries['result']) && is_array($timeEntries['result'])) {
        debugLog("Time entries found", count($timeEntries['result']));
        foreach ($timeEntries['result'] as $entry) {
            $taskId = $entry['TASK_ID'] ?? null;
            $minutes = (int)($entry['MINUTES'] ?? 0);

            if ($taskId) {
                if (!isset($taskTimeMap[$taskId])) {
                    $taskTimeMap[$taskId] = 0;
                    $processedTaskIds[] = $taskId;
                }
                $taskTimeMap[$taskId] += $minutes;
            }
        }
    } else {
        debugLog("No time entries found");
    }

    return ['taskTimeMap' => $taskTimeMap, 'processedTaskIds' => $processedTaskIds];
}

function countTaskIterations($taskId, $employeeId, $dateFrom, $dateTo) {
    $comments = callBitrix24API('task.commentitem.getlist', [
        'TASKID' => $taskId
    ]);

    $iterationCount = 0;

    if (isset($comments['result']) && is_array($comments['result'])) {
        foreach ($comments['result'] as $comment) {
            $message = strtolower($comment['POST_MESSAGE'] ?? '');
            if (strpos($message, 'возвращена в работу') !== false) {
                $iterationCount++;
            }
        }
    }

    return $iterationCount;
}

function getEmployeeMonthlyStats($employeeId, $currentYear) {
    debugLog("getEmployeeMonthlyStats for employee $employeeId, year $currentYear");
    
    $monthlyStats = [];
    $totalYearMinutes = 0;

    for ($month = 1; $month <= 12; $month++) {
        $dateFrom = date('Y-m-d', mktime(0, 0, 0, $month, 1, $currentYear));
        $dateTo = date('Y-m-t', mktime(0, 0, 0, $month, 1, $currentYear));

        $timeEntries = callBitrix24API('task.elapseditem.getlist', [
            'ORDER' => ['ID' => 'DESC'],
            'FILTER' => [
                '>=CREATED_DATE' => $dateFrom . ' 00:00:00',
                '<=CREATED_DATE' => $dateTo . ' 23:59:59',
                'USER_ID' => $employeeId
            ],
            'SELECT' => ['ID', 'MINUTES', 'CREATED_DATE', 'TASK_ID']
        ]);

        $totalMinutes = 0;
        $entriesCount = 0;

        if (isset($timeEntries['result']) && is_array($timeEntries['result'])) {
            $entriesCount = count($timeEntries['result']);
            foreach ($timeEntries['result'] as $entry) {
                $minutes = (int)($entry['MINUTES'] ?? 0);
                $totalMinutes += $minutes;
            }
        }

        $totalYearMinutes += $totalMinutes;
        $hours = round($totalMinutes / 60, 1);

        $monthlyStats[] = [
            'month' => $month,
            'month_name' => date('M', mktime(0, 0, 0, $month, 1, $currentYear)),
            'hours' => $hours,
            'minutes' => $totalMinutes,
            'entries_count' => $entriesCount
        ];
    }
    
    debugLog("Monthly stats calculated", $monthlyStats);
    return $monthlyStats;
}

try {
    $action = $input['action'] ?? '';

    if ($action === 'publishToChannel') {
        $result = publishTasksToChannel();
        echo json_encode($result);
        exit;
    }

    if ($action === 'getLastReleaseDate') {
        $lastDate = getLastReleaseDate();
        echo json_encode(['success' => true, 'last_release_date' => $lastDate]);
        exit;
    }

    $statistics = getTasksStatistics($dateFrom, $dateTo);
    debugLog("Statistics ready", $statistics);

    if ($employeeId) {
        debugLog("Getting detailed data for employee", $employeeId);
        
        $allTasksCombined = getAllRelevantTasks($employeeId, $dateFrom, $dateTo);
        debugLog("Tasks for employee", count($allTasksCombined));
        
        $currentYear = date('Y');
        $monthlyStats = getEmployeeMonthlyStats($employeeId, $currentYear);
        
        $formattedTasks = [];

        foreach ($allTasksCombined as $task) {
            $formattedTasks[] = [
                'ID' => $task['id'] ?? '',
                'TITLE' => $task['title'] ?? 'Без названия',
                'CREATED_DATE' => $task['createdDate'] ?? '',
                'CLOSED_DATE' => $task['closedDate'] ?? '',
                'STATUS' => $task['status'] ?? '',
                'DESCRIPTION' => $task['description'] ?? '',
                'TIME_MINUTES' => $task['TIME_MINUTES'] ?? 0,
                'TIME_HOURS' => $task['TIME_HOURS'] ?? 0,
                'ITERATIONS' => $task['ITERATIONS'] ?? 0
            ];
        }

        debugLog("Sending response for employee", [
            'tasks_count' => count($formattedTasks),
            'monthlyStats_count' => count($monthlyStats)
        ]);
        
        echo json_encode([
            'success' => true,
            'data' => $formattedTasks,
            'monthlyStats' => $monthlyStats,
            'currentYear' => $currentYear,
            'statistics' => $statistics
        ]);
        exit;
    }

    $employees = [];
    debugLog("Processing employees list", EMPLOYEE_IDS);

    foreach (EMPLOYEE_IDS as $id) {
        debugLog("Processing employee", $id);
        
        $user = callBitrix24API('user.get', [
            'filter' => ['ID' => $id],
            'select' => ['ID', 'NAME', 'LAST_NAME']
        ]);

        if (isset($user['error']) || empty($user['result'])) {
            debugLog("User not found or error", $id);
            continue;
        }

        $userData = $user['result'][0];
        debugLog("User data", $userData);

        $employeeData = [
            'ID' => $userData['ID'],
            'NAME' => $userData['NAME'],
            'LAST_NAME' => $userData['LAST_NAME']
        ];

        $allRelevantTasks = getAllRelevantTasks($id, $dateFrom, $dateTo);
        debugLog("Tasks for employee $id", count($allRelevantTasks));

        $totalTasks = count($allRelevantTasks);
        $totalTimeMinutes = 0;
        $timeLogs = [];
        $totalIterations = 0;

        foreach ($allRelevantTasks as $task) {
            $timeMinutes = $task['TIME_MINUTES'] ?? 0;
            $timeHours = $task['TIME_HOURS'] ?? 0;
            $iterations = $task['ITERATIONS'] ?? 0;
            $totalTimeMinutes += $timeMinutes;
            $totalIterations += $iterations;

            if ($timeMinutes > 0) {
                $timeLogs[] = [
                    'taskId' => $task['id'], 
                    'title' => $task['title'] ?? 'Без названия',
                    'hours' => $timeHours,
                    'status' => $task['status'],
                    'iterations' => $iterations
                ];
            }
        }

        $totalTimeHours = round($totalTimeMinutes / 60, 1);

        $employeeData['TASKS_COUNT'] = $totalTasks;
        $employeeData['TOTAL_TIME_HOURS'] = $totalTimeHours;
        $employeeData['TIME_LOGS'] = $timeLogs;
        $employeeData['TOTAL_ITERATIONS'] = $totalIterations;
        $employees[] = $employeeData;
        
        debugLog("Employee processed", [
            'id' => $id,
            'tasks' => $totalTasks,
            'hours' => $totalTimeHours,
            'time_logs' => count($timeLogs)
        ]);
    }

    debugLog("Sending final response", [
        'employees_count' => count($employees),
        'statistics' => $statistics
    ]);

    echo json_encode([
        'success' => true,
        'data' => $employees,
        'statistics' => $statistics
    ]);

} catch (Exception $e) {
    debugLog("ERROR", $e->getMessage());
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}
?>