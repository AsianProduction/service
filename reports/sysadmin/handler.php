<?php
require_once '../../config.php';
header('Content-Type: application/json');

$logFile = __DIR__ . '/debug.log';

function writeLog($message, $data = null) {
    global $logFile;
    $timestamp = date('Y-m-d H:i:s');
    $logMessage = "[$timestamp] $message";
    
    if ($data !== null) {
        $logMessage .= "\n" . json_encode($data, JSON_UNESCAPED_UNICODE);
    }
    
    file_put_contents($logFile, $logMessage . "\n", FILE_APPEND);
}

writeLog("=== НОВЫЙ ЗАПРОС ===");

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $input = $_GET;
} else {
    $input = $_POST;
    if (empty($input)) {
        $rawInput = file_get_contents('php://input');
        if (!empty($rawInput)) {
            $input = json_decode($rawInput, true);
        }
    }
}

$dateFrom = $input['dateFrom'] ?? DEFAULT_DATE_FROM;
$dateTo = $input['dateTo'] ?? DEFAULT_DATE_TO;
$employeeId = $input['employeeId'] ?? null;
$topCreatorId = $input['topCreatorId'] ?? null;

writeLog("Input", ['dateFrom' => $dateFrom, 'dateTo' => $dateTo, 'employeeId' => $employeeId, 'topCreatorId' => $topCreatorId]);

function isTaskOverdue($task) {
    $deadline = $task['deadline'] ?? null;
    $closedDate = $task['closedDate'] ?? null;
    $statusChangedDate = $task['statusChangedDate'] ?? null;
    
    if (!$deadline) return false;
    
    $endDate = $closedDate ?: $statusChangedDate;
    if (!$endDate) return false;
    
    return strtotime($endDate) > strtotime($deadline);
}

try {
    if ($employeeId) {
        writeLog("Getting employee detail", $employeeId);
        
        $tasks = callBitrix24API('tasks.task.list', [
            'filter' => [
                'RESPONSIBLE_ID' => $employeeId,
                '>=CREATED_DATE' => $dateFrom . ' 00:00:00',
                '<=CREATED_DATE' => $dateTo . ' 23:59:59'
            ],
            'select' => ['ID', 'TITLE', 'CREATED_DATE', 'STATUS', 'CLOSED_DATE', 'DEADLINE', 'CREATED_BY', 'CHANGED_DATE']
        ]);
        
        $employeeTasks = [];
        $onTimeTasks = 0;
        $overdueTasks = 0;
        
        if (isset($tasks['result']['tasks'])) {
            writeLog("Employee tasks raw data", $tasks['result']['tasks'][0] ?? []);
            foreach ($tasks['result']['tasks'] as $task) {
                $isCompleted = ($task['status'] ?? 0) == 5;
                $statusChangedDate = null;
                
                if ($isCompleted) {
                    $statusChangedDate = $task['closedDate'] ?? null;
                } elseif (($task['status'] ?? 0) == 4) {
                    $statusChangedDate = $task['changedDate'] ?? null;
                }
                
                $isOverdue = isTaskOverdue([
                    'deadline' => $task['deadline'] ?? null,
                    'closedDate' => $task['closedDate'] ?? null,
                    'statusChangedDate' => $statusChangedDate
                ]);
                
                if ($isCompleted && !$isOverdue) {
                    $onTimeTasks++;
                }
                
                if ($isOverdue) {
                    $overdueTasks++;
                }
                
                $employeeTasks[] = [
                    'ID' => $task['id'] ?? '',
                    'TITLE' => $task['title'] ?? 'Без названия',
                    'CREATED_DATE' => $task['createdDate'] ?? '',
                    'CLOSED_DATE' => $task['closedDate'] ?? '',
                    'DEADLINE' => $task['deadline'] ?? null,
                    'STATUS' => $task['status'] ?? 0,
                    'IS_COMPLETED' => $isCompleted,
                    'IS_OVERDUE' => $isOverdue,
                    'IS_ON_TIME' => $isCompleted && !$isOverdue,
                    'CREATED_BY' => $task['createdBy'] ?? null
                ];
            }
        }
        
        $totalTasks = count($employeeTasks);
        $completedTasks = 0;
        foreach ($employeeTasks as $task) {
            if ($task['IS_COMPLETED']) $completedTasks++;
        }
        
        $completionRate = $totalTasks > 0 ? round(($completedTasks / $totalTasks) * 100, 1) : 0;
        $onTimeRate = $completedTasks > 0 ? round(($onTimeTasks / $completedTasks) * 100, 1) : 0;
        
        $response = [
            'success' => true,
            'data' => $employeeTasks,
            'stats' => [
                'totalTasks' => $totalTasks,
                'completedTasks' => $completedTasks,
                'onTimeTasks' => $onTimeTasks,
                'overdueTasks' => $overdueTasks,
                'completionRate' => $completionRate,
                'onTimeRate' => $onTimeRate
            ]
        ];
        
        writeLog("Sending employee response", ['tasks_count' => count($employeeTasks)]);
        echo json_encode($response);
        exit;
    }
    
    if ($topCreatorId) {
        writeLog("Getting top creator tasks", [
            'creatorId' => $topCreatorId, 
            'dateFrom' => $dateFrom, 
            'dateTo' => $dateTo, 
            'PROJECT_IDS' => PROJECT_IDS,
            'filter' => [
                'GROUP_ID' => PROJECT_IDS,
                'CREATED_BY' => $topCreatorId,
                '>=CREATED_DATE' => $dateFrom . ' 00:00:00',
                '<=CREATED_DATE' => $dateTo . ' 23:59:59'
            ]
        ]);
        
        // Получаем ВСЕ задачи с пагинацией
        $allTasks = [];
        $start = 0;
        $pageSize = 50;
        
        do {
            $tasks = callBitrix24API('tasks.task.list', [
                'filter' => [
                    'GROUP_ID' => PROJECT_IDS,
                    'CREATED_BY' => $topCreatorId,
                    '>=CREATED_DATE' => $dateFrom . ' 00:00:00',
                    '<=CREATED_DATE' => $dateTo . ' 23:59:59'
                ],
                'select' => ['ID', 'TITLE', 'CREATED_DATE', 'STATUS', 'CLOSED_DATE', 'DEADLINE', 'CREATED_BY', 'CHANGED_DATE', 'RESPONSIBLE_ID'],
                'start' => $start
            ]);
            
            if (isset($tasks['result']['tasks']) && count($tasks['result']['tasks']) > 0) {
                $allTasks = array_merge($allTasks, $tasks['result']['tasks']);
                $start += $pageSize;
            } else {
                break;
            }
            
        } while (true);
        
        writeLog("Top creator tasks raw response", [
            'total_tasks_found' => count($allTasks),
            'first_task' => $allTasks[0] ?? null
        ]);
        
        $creatorTasks = [];
        
        foreach ($allTasks as $task) {
            $isCompleted = ($task['status'] ?? 0) == 5;
            $statusChangedDate = null;
            
            if ($isCompleted) {
                $statusChangedDate = $task['closedDate'] ?? null;
            } elseif (($task['status'] ?? 0) == 4) {
                $statusChangedDate = $task['changedDate'] ?? null;
            }
            
            $isOverdue = isTaskOverdue([
                'deadline' => $task['deadline'] ?? null,
                'closedDate' => $task['closedDate'] ?? null,
                'statusChangedDate' => $statusChangedDate
            ]);
            
            $creatorTasks[] = [
                'ID' => $task['id'] ?? '',
                'TITLE' => $task['title'] ?? 'Без названия',
                'CREATED_DATE' => $task['createdDate'] ?? '',
                'CLOSED_DATE' => $task['closedDate'] ?? '',
                'DEADLINE' => $task['deadline'] ?? null,
                'STATUS' => $task['status'] ?? 0,
                'IS_COMPLETED' => $isCompleted,
                'IS_OVERDUE' => $isOverdue,
                'IS_ON_TIME' => $isCompleted && !$isOverdue,
                'CREATED_BY' => $task['createdBy'] ?? null,
                'RESPONSIBLE_ID' => $task['responsibleId'] ?? null
            ];
        }
        
        $response = [
            'success' => true,
            'data' => $creatorTasks
        ];
        
        writeLog("Sending creator tasks response", [
            'tasks_count' => count($creatorTasks),
            'expected_count_in_main' => 'Смотрим логи основного запроса'
        ]);
        echo json_encode($response);
        exit;
    }
    
    writeLog("Getting main report");
    
    // Получаем ВСЕ задачи с пагинацией для основного отчета
    $allMainTasks = [];
    $start = 0;
    $pageSize = 50;
    
    do {
        $tasks = callBitrix24API('tasks.task.list', [
            'filter' => [
                'GROUP_ID' => PROJECT_IDS,
                '>=CREATED_DATE' => $dateFrom . ' 00:00:00',
                '<=CREATED_DATE' => $dateTo . ' 23:59:59'
            ],
            'select' => ['ID', 'STATUS', 'CREATED_BY', 'CLOSED_DATE', 'DEADLINE', 'CHANGED_DATE', 'CREATED_DATE'],
            'start' => $start
        ]);
        
        if (isset($tasks['result']['tasks']) && count($tasks['result']['tasks']) > 0) {
            $allMainTasks = array_merge($allMainTasks, $tasks['result']['tasks']);
            $start += $pageSize;
        } else {
            break;
        }
        
    } while (true);
    
    writeLog("Main report tasks count", ['total_tasks' => count($allMainTasks)]);
    
    $totalTasks = 0;
    $completedTasks = 0;
    $onTimeTasks = 0;
    $overdueTasks = 0;
    $taskCreators = [];
    
    if (count($allMainTasks) > 0) {
        $totalTasks = count($allMainTasks);
        foreach ($allMainTasks as $task) {
            $status = $task['status'] ?? 0;
            $createdBy = $task['createdBy'] ?? null;
            $isCompleted = $status == 5;
            
            $statusChangedDate = null;
            if ($isCompleted) {
                $statusChangedDate = $task['closedDate'] ?? null;
            } elseif ($status == 4) {
                $statusChangedDate = $task['changedDate'] ?? null;
            }
            
            $isOverdue = isTaskOverdue([
                'deadline' => $task['deadline'] ?? null,
                'closedDate' => $task['closedDate'] ?? null,
                'statusChangedDate' => $statusChangedDate
            ]);
            
            if ($isCompleted) {
                $completedTasks++;
                if (!$isOverdue) {
                    $onTimeTasks++;
                }
            }
            
            if ($isOverdue) {
                $overdueTasks++;
            }
            
            if ($createdBy) {
                $taskCreators[$createdBy] = ($taskCreators[$createdBy] ?? 0) + 1;
            }
        }
    }
    
    writeLog("Task creators count", [
        'total_creators' => count($taskCreators), 
        'top_5' => array_slice($taskCreators, 0, 5, true),
        'detailed_counts' => $taskCreators
    ]);
    
    $topCreators = [];
    arsort($taskCreators);
    $topCreatorIds = array_slice(array_keys($taskCreators), 0, 5);
    
    foreach ($topCreatorIds as $creatorId) {
        $user = callBitrix24API('user.get', [
            'filter' => ['ID' => $creatorId],
            'select' => ['ID', 'NAME', 'LAST_NAME', 'PERSONAL_PHOTO']
        ]);
        
        if (isset($user['result'][0])) {
            $userData = $user['result'][0];
            $topCreators[] = [
                'id' => $creatorId,
                'name' => trim(($userData['NAME'] ?? '') . ' ' . ($userData['LAST_NAME'] ?? '')),
                'taskCount' => $taskCreators[$creatorId]
            ];
        }
    }
    
    writeLog("Top creators final", $topCreators);
    
    // Теперь для каждого топа проверяем реальное количество задач
    foreach ($topCreators as &$creator) {
        $creatorTasksCount = 0;
        foreach ($allMainTasks as $task) {
            if (($task['createdBy'] ?? null) == $creator['id']) {
                $creatorTasksCount++;
            }
        }
        writeLog("Creator tasks verification", [
            'creator_id' => $creator['id'],
            'name' => $creator['name'],
            'count_in_taskCreators' => $creator['taskCount'],
            'actual_count_from_tasks' => $creatorTasksCount
        ]);
    }
    
    $employees = [];
    foreach (EMPLOYEE_IDS as $empId) {
        writeLog("Processing employee", $empId);
        
        $user = callBitrix24API('user.get', [
            'filter' => ['ID' => $empId],
            'select' => ['ID', 'NAME', 'LAST_NAME']
        ]);
        
        if (!isset($user['result'][0])) {
            continue;
        }
        
        $userData = $user['result'][0];
        
        $tasks = callBitrix24API('tasks.task.list', [
            'filter' => [
                'RESPONSIBLE_ID' => $empId,
                '>=CREATED_DATE' => $dateFrom . ' 00:00:00',
                '<=CREATED_DATE' => $dateTo . ' 23:59:59'
            ],
            'select' => ['ID', 'STATUS', 'CLOSED_DATE', 'DEADLINE', 'CHANGED_DATE', 'CREATED_DATE']
        ]);
        
        $empTotalTasks = 0;
        $empCompletedTasks = 0;
        $empOnTimeTasks = 0;
        $empOverdueTasks = 0;
        
        if (isset($tasks['result']['tasks'])) {
            $empTotalTasks = count($tasks['result']['tasks']);
            foreach ($tasks['result']['tasks'] as $task) {
                $status = $task['status'] ?? 0;
                $isCompleted = $status == 5;
                
                $statusChangedDate = null;
                if ($isCompleted) {
                    $statusChangedDate = $task['closedDate'] ?? null;
                } elseif ($status == 4) {
                    $statusChangedDate = $task['changedDate'] ?? null;
                }
                
                $isOverdue = isTaskOverdue([
                    'deadline' => $task['deadline'] ?? null,
                    'closedDate' => $task['closedDate'] ?? null,
                    'statusChangedDate' => $statusChangedDate
                ]);
                
                if ($isCompleted) {
                    $empCompletedTasks++;
                    if (!$isOverdue) {
                        $empOnTimeTasks++;
                    }
                }
                
                if ($isOverdue) {
                    $empOverdueTasks++;
                }
            }
        }
        
        $empCompletionRate = $empTotalTasks > 0 ? round(($empCompletedTasks / $empTotalTasks) * 100, 1) : 0;
        $empOnTimeRate = $empCompletedTasks > 0 ? round(($empOnTimeTasks / $empCompletedTasks) * 100, 1) : 0;
        
        $employees[] = [
            'ID' => $userData['ID'],
            'NAME' => $userData['NAME'] ?? '',
            'LAST_NAME' => $userData['LAST_NAME'] ?? '',
            'STATS' => [
                'totalTasks' => $empTotalTasks,
                'completedTasks' => $empCompletedTasks,
                'onTimeTasks' => $empOnTimeTasks,
                'overdueTasks' => $empOverdueTasks,
                'completionRate' => $empCompletionRate,
                'onTimeRate' => $empOnTimeRate
            ],
            'TASKS_COUNT' => $empTotalTasks
        ];
    }
    
    $completionRate = $totalTasks > 0 ? round(($completedTasks / $totalTasks) * 100, 1) : 0;
    $onTimeRate = $completedTasks > 0 ? round(($onTimeTasks / $completedTasks) * 100, 1) : 0;
    
    $response = [
        'success' => true,
        'data' => $employees,
        'statistics' => [
            'totalTasks' => $totalTasks,
            'completedTasks' => $completedTasks,
            'onTimeTasks' => $onTimeTasks,
            'overdueTasks' => $overdueTasks,
            'completionRate' => $completionRate,
            'onTimeRate' => $onTimeRate,
            'topCreators' => $topCreators
        ]
    ];
    
    writeLog("Sending main response", [
        'employees_count' => count($employees),
        'statistics' => $response['statistics']
    ]);
    
    echo json_encode($response);
    
} catch (Exception $e) {
    writeLog("Exception", [
        'message' => $e->getMessage(),
        'file' => $e->getFile(),
        'line' => $e->getLine()
    ]);
    
    echo json_encode([
        'success' => false,
        'error' => 'Server error: ' . $e->getMessage()
    ]);
}

writeLog("=== DONE ===");
?>