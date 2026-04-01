<?php
require_once '../../config.php';
header('Content-Type: application/json');

$input = json_decode(file_get_contents('php://input'), true);
if (json_last_error() !== JSON_ERROR_NONE) {
    echo json_encode(['success' => false, 'error' => 'Invalid JSON input']);
    exit;
}

$dateFrom = $input['dateFrom'] ?? DEFAULT_DATE_FROM;
$dateTo = $input['dateTo'] ?? DEFAULT_DATE_TO;
$employeeId = $input['employeeId'] ?? null;

define('MONTHLY_HOURS_NORM', 90);
define('BONUS_TAGS', ['Дежурство', 'Обновление 1С']);

function getAllTasksWithPagination($filter, $select = ['ID']) {
    $allTasks = [];
    $start = 0;
    
    do {
        $tasks = callBitrix24API('tasks.task.list', [
            'filter' => $filter,
            'select' => $select,
            'order' => ['ID' => 'ASC'],
            'start' => $start
        ]);

        if (isset($tasks['result']['tasks']) && is_array($tasks['result']['tasks'])) {
            $allTasks = array_merge($allTasks, $tasks['result']['tasks']);
            if (count($tasks['result']['tasks']) < 50) break;
            $start += 50;
        } else {
            break;
        }
        
        if ($start > 1000) break;
        
    } while (true);

    return $allTasks;
}

function getTasksStatistics($dateFrom, $dateTo) {
    $statistics = [];
    $projectTypes = PROJECT_TYPES;
    
    foreach ($projectTypes as $type => $projects) {
        if (empty($projects)) continue;
        
        $receivedTasks = getAllTasksWithPagination([
            'GROUP_ID' => $projects,
            '>=CREATED_DATE' => $dateFrom . ' 00:00:00',
            '<=CREATED_DATE' => $dateTo . ' 23:59:59'
        ], ['ID']);

        $completedTasks = getAllTasksWithPagination([
            'GROUP_ID' => $projects,
            'STATUS' => [4, 5],
            '>=CLOSED_DATE' => $dateFrom . ' 00:00:00',
            '<=CLOSED_DATE' => $dateTo . ' 23:59:59'
        ], ['ID']);

        $statistics[$type . 'Received'] = count($receivedTasks);
        $statistics[$type . 'Completed'] = count($completedTasks);
    }

    return $statistics;
}

function getTaskTags($taskData) {
    $tags = [];
    
    if (isset($taskData['tags']) && is_array($taskData['tags'])) {
        foreach ($taskData['tags'] as $tag) {
            if (is_array($tag) && isset($tag['title'])) {
                $tags[] = $tag['title'];
            } elseif (is_string($tag)) {
                $tags[] = $tag;
            }
        }
    }
    
    return $tags;
}

function getEmployeeTasks($employeeId, $dateFrom, $dateTo) {
    $allTasks = [];
    $taskTimeMap = [];
    $bonusTaskTimeMap = [];
    
    $timeEntries = callBitrix24API('task.elapseditem.getlist', [
        'ORDER' => ['ID' => 'DESC'],
        'FILTER' => [
            '>=CREATED_DATE' => $dateFrom . ' 00:00:00',
            '<=CREATED_DATE' => $dateTo . ' 23:59:59',
            'USER_ID' => $employeeId
        ],
        'SELECT' => ['TASK_ID', 'MINUTES', 'CREATED_DATE']
    ]);
    
    if (isset($timeEntries['result']) && is_array($timeEntries['result'])) {
        foreach ($timeEntries['result'] as $entry) {
            $taskId = $entry['TASK_ID'] ?? null;
            $minutes = (int)($entry['MINUTES'] ?? 0);
            if ($taskId) {
                if (!isset($taskTimeMap[$taskId])) {
                    $taskTimeMap[$taskId] = 0;
                }
                $taskTimeMap[$taskId] += $minutes;
            }
        }
    }
    
    $filters = [
        ['RESPONSIBLE_ID' => $employeeId],
        ['ACCOMPLICE' => $employeeId],
        ['AUDITOR' => $employeeId]
    ];
    
    foreach ($filters as $filter) {
        $filter['>=CREATED_DATE'] = $dateFrom . ' 00:00:00';
        $filter['<=CREATED_DATE'] = $dateTo . ' 23:59:59';
        
        $tasks = callBitrix24API('tasks.task.list', [
            'filter' => $filter,
            'select' => ['ID', 'TITLE', 'CREATED_DATE', 'STATUS', 'CLOSED_DATE', 'DESCRIPTION', 'RESPONSIBLE_ID', 'GROUP_ID', 'TIME_ESTIMATE', 'TAGS']
        ]);
        
        if (isset($tasks['result']['tasks'])) {
            foreach ($tasks['result']['tasks'] as $task) {
                $taskId = $task['id'];
                if (!isset($allTasks[$taskId])) {
                    $tags = getTaskTags($task);
                    $totalMinutes = $taskTimeMap[$taskId] ?? 0;
                    
                    $isBonusTask = false;
                    foreach ($tags as $tag) {
                        if (in_array($tag, BONUS_TAGS)) {
                            $isBonusTask = true;
                            break;
                        }
                    }
                    
                    if ($isBonusTask) {
                        $bonusTaskTimeMap[$taskId] = $totalMinutes;
                        $regularMinutes = 0;
                    } else {
                        $regularMinutes = $totalMinutes;
                    }
                    
                    $task['REGULAR_TIME_MINUTES'] = $regularMinutes;
                    $task['BONUS_TIME_MINUTES'] = $bonusTaskTimeMap[$taskId] ?? 0;
                    $task['TOTAL_TIME_MINUTES'] = $regularMinutes + ($bonusTaskTimeMap[$taskId] ?? 0);
                    $task['REGULAR_TIME_HOURS'] = round($regularMinutes / 60, 1);
                    $task['BONUS_TIME_HOURS'] = round(($bonusTaskTimeMap[$taskId] ?? 0) / 60, 1);
                    $task['TOTAL_TIME_HOURS'] = round($task['TOTAL_TIME_MINUTES'] / 60, 1);
                    $task['IS_BONUS'] = $isBonusTask;
                    $task['TAGS'] = $tags;
                    $allTasks[$taskId] = $task;
                }
            }
        }
    }
    
    $tasksWithTimeIds = array_keys($taskTimeMap);
    foreach ($tasksWithTimeIds as $taskId) {
        if (!isset($allTasks[$taskId])) {
            $task = callBitrix24API('tasks.task.get', [
                'taskId' => $taskId,
                'select' => ['ID', 'TITLE', 'CREATED_DATE', 'STATUS', 'CLOSED_DATE', 'DESCRIPTION', 'RESPONSIBLE_ID', 'GROUP_ID', 'TIME_ESTIMATE', 'TAGS']
            ]);
            
            if (isset($task['result']['task'])) {
                $taskData = $task['result']['task'];
                $tags = getTaskTags($taskData);
                $totalMinutes = $taskTimeMap[$taskId] ?? 0;
                
                $isBonusTask = false;
                foreach ($tags as $tag) {
                    if (in_array($tag, BONUS_TAGS)) {
                        $isBonusTask = true;
                        break;
                    }
                }
                
                if ($isBonusTask) {
                    $bonusTaskTimeMap[$taskId] = $totalMinutes;
                    $regularMinutes = 0;
                } else {
                    $regularMinutes = $totalMinutes;
                }
                
                $taskData['REGULAR_TIME_MINUTES'] = $regularMinutes;
                $taskData['BONUS_TIME_MINUTES'] = $bonusTaskTimeMap[$taskId] ?? 0;
                $taskData['TOTAL_TIME_MINUTES'] = $regularMinutes + ($bonusTaskTimeMap[$taskId] ?? 0);
                $taskData['REGULAR_TIME_HOURS'] = round($regularMinutes / 60, 1);
                $taskData['BONUS_TIME_HOURS'] = round(($bonusTaskTimeMap[$taskId] ?? 0) / 60, 1);
                $taskData['TOTAL_TIME_HOURS'] = round($taskData['TOTAL_TIME_MINUTES'] / 60, 1);
                $taskData['IS_BONUS'] = $isBonusTask;
                $taskData['TAGS'] = $tags;
                $allTasks[$taskId] = $taskData;
            }
        }
    }
    
    $result = [];
    foreach ($allTasks as $task) {
        $result[] = [
            'ID' => $task['id'] ?? '',
            'TITLE' => $task['title'] ?? 'Без названия',
            'CREATED_DATE' => $task['createdDate'] ?? '',
            'CLOSED_DATE' => $task['closedDate'] ?? '',
            'STATUS' => $task['status'] ?? '',
            'DESCRIPTION' => $task['description'] ?? '',
            'REGULAR_TIME_HOURS' => $task['REGULAR_TIME_HOURS'] ?? 0,
            'BONUS_TIME_HOURS' => $task['BONUS_TIME_HOURS'] ?? 0,
            'TOTAL_TIME_HOURS' => $task['TOTAL_TIME_HOURS'] ?? 0,
            'REGULAR_TIME_MINUTES' => $task['REGULAR_TIME_MINUTES'] ?? 0,
            'BONUS_TIME_MINUTES' => $task['BONUS_TIME_MINUTES'] ?? 0,
            'RESPONSIBLE_ID' => $task['responsibleId'] ?? '',
            'GROUP_ID' => $task['groupId'] ?? '',
            'IS_BONUS' => $task['IS_BONUS'] ?? false,
            'TAGS' => $task['TAGS'] ?? []
        ];
    }
    
    return $result;
}

function getEmployeeMonthlyStats($employeeId, $currentYear) {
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
        
        $normPercentage = min(100, round(($hours / MONTHLY_HOURS_NORM) * 100, 1));

        $monthlyStats[] = [
            'month' => $month,
            'month_name' => date('M', mktime(0, 0, 0, $month, 1, $currentYear)),
            'hours' => $hours,
            'minutes' => $totalMinutes,
            'entries_count' => $entriesCount,
            'norm_percentage' => $normPercentage,
            'hours_norm' => MONTHLY_HOURS_NORM
        ];
    }
    
    return $monthlyStats;
}

function getEmployeeCompletionRate($employeeId, $dateFrom, $dateTo) {
    $filters = [
        ['RESPONSIBLE_ID' => $employeeId],
        ['ACCOMPLICE' => $employeeId]
    ];
    
    $allTasks = [];
    $completedTasks = [];
    
    foreach ($filters as $filter) {
        $filter['>=CREATED_DATE'] = $dateFrom . ' 00:00:00';
        $filter['<=CREATED_DATE'] = $dateTo . ' 23:59:59';
        
        $tasks = callBitrix24API('tasks.task.list', [
            'filter' => $filter,
            'select' => ['ID', 'STATUS']
        ]);
        
        if (isset($tasks['result']['tasks'])) {
            foreach ($tasks['result']['tasks'] as $task) {
                $taskId = $task['id'];
                if (!isset($allTasks[$taskId])) {
                    $allTasks[$taskId] = $task;
                    if (in_array($task['status'], [4, 5])) {
                        $completedTasks[$taskId] = $task;
                    }
                }
            }
        }
    }
    
    $totalTasks = count($allTasks);
    $completedCount = count($completedTasks);
    
    if ($totalTasks === 0) {
        return [
            'percentage' => 0,
            'total_tasks' => 0,
            'completed_tasks' => 0
        ];
    }
    
    return [
        'percentage' => round(($completedCount / $totalTasks) * 100, 1),
        'total_tasks' => $totalTasks,
        'completed_tasks' => $completedCount
    ];
}

try {
    $action = $input['action'] ?? '';
    
    if ($action === 'publishToChannel') {
        $lastReleaseDate = file_exists(LAST_RELEASE_FILE) ? 
            trim(file_get_contents(LAST_RELEASE_FILE)) : 
            date('Y-m-d', strtotime('-1 month'));
        
        $dateFrom = date('Y-m-d', strtotime($lastReleaseDate . ' +1 day'));
        $dateTo = date('Y-m-d');
        
        $taskFilter = [
            'GROUP_ID' => PROJECT_IDS,
            'STATUS' => [4, 5],
            '>=CLOSED_DATE' => $dateFrom . ' 00:00:00',
            '<=CLOSED_DATE' => $dateTo . ' 23:59:59'
        ];
        
        $tasks = callBitrix24API('tasks.task.list', [
            'filter' => $taskFilter,
            'select' => ['ID', 'TITLE', 'CLOSED_DATE', 'STATUS', 'GROUP_ID', 'CREATED_BY', 'RESPONSIBLE_ID'],
            'order' => ['CLOSED_DATE' => 'ASC']
        ]);
        
        if (!isset($tasks['result']['tasks']) || empty($tasks['result']['tasks'])) {
            echo json_encode(['success' => false, 'error' => 'Не найдено задач для публикации']);
            exit;
        }
        
        $tasksToPublish = $tasks['result']['tasks'];
        $currentDate = date('d.m.Y H:i');
        
        $message = "✅ Обновлена ERP {$currentDate}\n";
        $message .= "В данное обновление вошли следующие исправления/доработки:\n\n";
        
        foreach ($tasksToPublish as $task) {
            $taskId = $task['id'] ?? 'N/A';
            $taskTitle = $task['title'] ?? 'Без названия';
            $groupId = $task['groupId'] ?? null;
            
            $flag = $groupId == 62 ? "🇷🇺" : ($groupId == 63 ? "🇹🇷" : "🏴");
            $taskUrl = "https://crm.stella-pro.ru/company/personal/user/1311/tasks/task/view/{$taskId}/";
            
            $message .= "{$flag} {$taskId} - {$taskTitle}\n";
            $message .= "  🔗 Ссылка: {$taskUrl}\n\n";
        }
        
        $message .= "Необходимо проверить функционал в боевой базе.";
        
        $publishResult = callBitrix24API('im.message.add', [
            'DIALOG_ID' => "chat" . CHAT_ID,
            'MESSAGE' => $message
        ]);
        
        if (isset($publishResult['result'])) {
            file_put_contents(LAST_RELEASE_FILE, $dateTo);
            
            echo json_encode([
                'success' => true, 
                'published_tasks' => count($tasksToPublish),
                'last_release_date' => $dateTo
            ]);
        } else {
            echo json_encode(['success' => false, 'error' => 'Ошибка публикации в канал']);
        }
        exit;
    }
    
    if ($action === 'getLastReleaseDate') {
        $lastDate = file_exists(LAST_RELEASE_FILE) ? 
            trim(file_get_contents(LAST_RELEASE_FILE)) : 
            date('Y-m-d', strtotime('-1 month'));
        echo json_encode(['success' => true, 'last_release_date' => $lastDate]);
        exit;
    }
    
    if ($employeeId) {
        $tasks = getEmployeeTasks($employeeId, $dateFrom, $dateTo);
        $currentYear = date('Y');
        $monthlyStats = getEmployeeMonthlyStats($employeeId, $currentYear);
        $completionRate = getEmployeeCompletionRate($employeeId, $dateFrom, $dateTo);
        
        echo json_encode([
            'success' => true,
            'data' => $tasks,
            'monthlyStats' => $monthlyStats,
            'completionRate' => $completionRate,
            'currentYear' => $currentYear,
            'monthlyNormHours' => MONTHLY_HOURS_NORM
        ]);
        exit;
    }
    
    $statistics = getTasksStatistics($dateFrom, $dateTo);
    $employees = [];
    
    foreach (EMPLOYEE_IDS as $id) {
        $user = callBitrix24API('user.get', [
            'filter' => ['ID' => $id],
            'select' => ['ID', 'NAME', 'LAST_NAME']
        ]);
        
        if (isset($user['error']) || empty($user['result'])) {
            continue;
        }
        
        $userData = $user['result'][0];
        $tasks = getEmployeeTasks($id, $dateFrom, $dateTo);
        $completionRate = getEmployeeCompletionRate($id, $dateFrom, $dateTo);
        
        $totalRegularMinutes = 0;
        $totalBonusMinutes = 0;
        $regularTimeLogs = [];
        $bonusTimeLogs = [];
        
        foreach ($tasks as $task) {
            $regularMinutes = $task['REGULAR_TIME_MINUTES'] ?? 0;
            $bonusMinutes = $task['BONUS_TIME_MINUTES'] ?? 0;
            
            $totalRegularMinutes += $regularMinutes;
            $totalBonusMinutes += $bonusMinutes;
            
            if ($regularMinutes > 0) {
                $regularTimeLogs[] = [
                    'taskId' => $task['ID'],
                    'title' => $task['TITLE'] ?? 'Без названия',
                    'hours' => round($regularMinutes / 60, 1),
                    'type' => 'regular'
                ];
            }
            
            if ($bonusMinutes > 0) {
                $bonusTimeLogs[] = [
                    'taskId' => $task['ID'],
                    'title' => $task['TITLE'] ?? 'Без названия',
                    'hours' => round($bonusMinutes / 60, 1),
                    'type' => 'bonus',
                    'tags' => $task['TAGS'] ?? []
                ];
            }
        }
        
        $totalRegularHours = round($totalRegularMinutes / 60, 1);
        $totalBonusHours = round($totalBonusMinutes / 60, 1);
        $totalHours = $totalRegularHours + $totalBonusHours;
        
        $normPercentage = min(100, round(($totalRegularHours / MONTHLY_HOURS_NORM) * 100, 1));
        
        $employees[] = [
            'ID' => $userData['ID'],
            'NAME' => $userData['NAME'],
            'LAST_NAME' => $userData['LAST_NAME'],
            'TOTAL_TIME_HOURS' => $totalHours,
            'REGULAR_TIME_HOURS' => $totalRegularHours,
            'BONUS_TIME_HOURS' => $totalBonusHours,
            'NORM_PERCENTAGE' => $normPercentage,
            'COMPLETION_RATE' => $completionRate['percentage'],
            'TOTAL_TASKS' => $completionRate['total_tasks'],
            'COMPLETED_TASKS' => $completionRate['completed_tasks'],
            'REGULAR_TIME_LOGS' => $regularTimeLogs,
            'BONUS_TIME_LOGS' => $bonusTimeLogs,
            'TASKS_COUNT' => count($tasks)
        ];
    }
    
    echo json_encode([
        'success' => true,
        'data' => $employees,
        'statistics' => $statistics,
        'monthlyNormHours' => MONTHLY_HOURS_NORM
    ]);

} catch (Exception $e) {
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}
?>