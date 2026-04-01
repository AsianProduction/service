<?php
require_once __DIR__ . '/../config.php';

header('Content-Type: application/json');

$input = json_decode(file_get_contents('php://input'), true);
if (json_last_error() !== JSON_ERROR_NONE) {
    echo json_encode(['success' => false, 'error' => 'Invalid JSON input']);
    exit;
}

$action = $input['action'] ?? '';
$dateFrom = $input['dateFrom'] ?? DEFAULT_DATE_FROM;
$dateTo = $input['dateTo'] ?? DEFAULT_DATE_TO;
$employeeId = $input['employeeId'] ?? null;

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
        
        if (isset($tasks['result']['tasks'])) {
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
        
        $statistics[strtolower($type) . 'Received'] = count($receivedTasks);
        $statistics[strtolower($type) . 'Completed'] = count($completedTasks);
    }
    
    return $statistics;
}

function getAllRelevantTasks($employeeId, $dateFrom, $dateTo) {
    $allTasks = [];
    
    $timeEntries = callBitrix24API('task.elapseditem.getlist', [
        'ORDER' => ['ID' => 'DESC'],
        'FILTER' => [
            '>=CREATED_DATE' => $dateFrom . ' 00:00:00',
            '<=CREATED_DATE' => $dateTo . ' 23:59:59',
            'USER_ID' => $employeeId
        ],
        'SELECT' => ['ID', 'TASK_ID', 'MINUTES']
    ]);
    
    $taskTimeMap = [];
    if (isset($timeEntries['result'])) {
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
    
    $taskIds = array_keys($taskTimeMap);
    if (!empty($taskIds)) {
        $tasks = callBitrix24API('tasks.task.list', [
            'filter' => ['ID' => $taskIds],
            'select' => ['ID', 'TITLE', 'CREATED_DATE', 'STATUS', 'CLOSED_DATE', 'DESCRIPTION']
        ]);
        
        if (isset($tasks['result']['tasks'])) {
            foreach ($tasks['result']['tasks'] as $task) {
                $task['TIME_MINUTES'] = $taskTimeMap[$task['id']] ?? 0;
                $task['TIME_HOURS'] = round(($taskTimeMap[$task['id']] ?? 0) / 60, 1);
                $allTasks[] = $task;
            }
        }
    }
    
    $additionalFilters = [
        ['RESPONSIBLE_ID' => $employeeId, '>=CREATED_DATE' => $dateFrom, '<=CREATED_DATE' => $dateTo],
        ['RESPONSIBLE_ID' => $employeeId, '>=CLOSED_DATE' => $dateFrom, '<=CLOSED_DATE' => $dateTo]
    ];
    
    foreach ($additionalFilters as $filter) {
        $tasks = callBitrix24API('tasks.task.list', [
            'filter' => $filter,
            'select' => ['ID', 'TITLE', 'CREATED_DATE', 'STATUS', 'CLOSED_DATE', 'DESCRIPTION']
        ]);
        
        if (isset($tasks['result']['tasks'])) {
            foreach ($tasks['result']['tasks'] as $task) {
                $exists = false;
                foreach ($allTasks as $existingTask) {
                    if ($existingTask['id'] == $task['id']) {
                        $exists = true;
                        break;
                    }
                }
                if (!$exists) {
                    $task['TIME_MINUTES'] = 0;
                    $task['TIME_HOURS'] = 0;
                    $allTasks[] = $task;
                }
            }
        }
    }
    
    return $allTasks;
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
        
        $monthlyStats[] = [
            'month' => $month,
            'month_name' => date('M', mktime(0, 0, 0, $month, 1, $currentYear)),
            'hours' => $hours,
            'minutes' => $totalMinutes,
            'entries_count' => $entriesCount
        ];
    }
    
    return $monthlyStats;
}

function publishToChannel() {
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
        return ['success' => false, 'error' => 'Не найдено задач для публикации'];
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
        
        return [
            'success' => true, 
            'published_tasks' => count($tasksToPublish),
            'last_release_date' => $dateTo
        ];
    } else {
        return ['success' => false, 'error' => 'Ошибка публикации в канал'];
    }
}

function getSalarySettings() {
    if (!file_exists(SALARY_DATA_FILE)) {
        return ['success' => true, 'settings' => []];
    }
    
    $data = file_get_contents(SALARY_DATA_FILE);
    $settings = json_decode($data, true);
    
    return ['success' => true, 'settings' => $settings ?: []];
}

function saveSalarySettings($settings) {
    $result = file_put_contents(SALARY_DATA_FILE, 
        json_encode($settings, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    
    return ['success' => $result !== false];
}

function getSalaryFormulas() {
    if (!file_exists(FORMULAS_DATA_FILE)) {
        $defaultFormulas = [
            'basic' => [
                'name' => 'Основная формула',
                'formula' => 'fixed_salary + (hours * hourly_rate) + bonus - penalty',
                'description' => 'Базовая формула расчета: оклад + почасовая оплата + бонус - штраф'
            ],
            'hourly_only' => [
                'name' => 'Почасовая оплата',
                'formula' => 'hours * hourly_rate',
                'description' => 'Только почасовая оплата'
            ],
            'fixed_only' => [
                'name' => 'Фиксированный оклад',
                'formula' => 'fixed_salary',
                'description' => 'Только фиксированный оклад'
            ]
        ];
        file_put_contents(FORMULAS_DATA_FILE, json_encode($defaultFormulas, JSON_PRETTY_PRINT));
        return ['success' => true, 'formulas' => $defaultFormulas];
    }
    
    $data = file_get_contents(FORMULAS_DATA_FILE);
    $formulas = json_decode($data, true);
    
    return ['success' => true, 'formulas' => $formulas ?: []];
}

function saveSalaryFormula($formulaData) {
    $formulas = [];
    if (file_exists(FORMULAS_DATA_FILE)) {
        $data = file_get_contents(FORMULAS_DATA_FILE);
        $formulas = json_decode($data, true) ?: [];
    }
    
    $formulaId = uniqid('formula_');
    $formulas[$formulaId] = $formulaData;
    
    $result = file_put_contents(FORMULAS_DATA_FILE, 
        json_encode($formulas, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    
    return ['success' => $result !== false, 'formula_id' => $formulaId];
}

function calculateSalary($dateFrom, $dateTo, $formula = null) {
    if (!file_exists(SALARY_DATA_FILE)) {
        return ['success' => false, 'error' => 'Нет настроек зарплаты'];
    }
    
    $salarySettings = json_decode(file_get_contents(SALARY_DATA_FILE), true);
    $formulas = getSalaryFormulas()['formulas'] ?? [];
    
    if ($formula && isset($formulas[$formula])) {
        $selectedFormula = $formulas[$formula];
    } else {
        $selectedFormula = reset($formulas);
    }
    
    $results = [];
    $totalSalary = 0;
    
    foreach (EMPLOYEE_IDS as $employeeId) {
        $user = callBitrix24API('user.get', [
            'filter' => ['ID' => $employeeId],
            'select' => ['ID', 'NAME', 'LAST_NAME']
        ]);
        
        if (isset($user['error']) || empty($user['result'])) {
            continue;
        }
        
        $userData = $user['result'][0];
        $settings = $salarySettings[$employeeId] ?? [];
        
        if (empty($settings)) {
            continue;
        }
        
        $allRelevantTasks = getAllRelevantTasks($employeeId, $dateFrom, $dateTo);
        $totalTimeMinutes = 0;
        
        foreach ($allRelevantTasks as $task) {
            $totalTimeMinutes += $task['TIME_MINUTES'] ?? 0;
        }
        
        $hours = round($totalTimeMinutes / 60, 2);
        $fixed_salary = (float)($settings['fixed_salary'] ?? 0);
        $hourly_rate = (float)($settings['hourly_rate'] ?? 0);
        $bonus = (float)($settings['bonus'] ?? 0);
        $penalty = (float)($settings['penalty'] ?? 0);
        $kpi = (float)($settings['kpi'] ?? 0);
        
        $variables = [
            'fixed_salary' => $fixed_salary,
            'hourly_rate' => $hourly_rate,
            'hours' => $hours,
            'bonus' => $bonus,
            'penalty' => $penalty,
            'kpi' => $kpi
        ];
        
        $totalSalaryForEmployee = evaluateFormula($selectedFormula['formula'], $variables);
        $totalSalary += $totalSalaryForEmployee;
        
        $customFields = [];
        foreach ($settings as $key => $value) {
            if (!in_array($key, ['fixed_salary', 'hourly_rate', 'bonus', 'penalty', 'kpi', 'formula'])) {
                $customFields[$key] = $value;
            }
        }
        
        $results[] = [
            'employee_id' => $employeeId,
            'name' => $userData['NAME'] . ' ' . $userData['LAST_NAME'],
            'hours' => $hours,
            'variables' => $variables,
            'custom_fields' => $customFields,
            'total_salary' => $totalSalaryForEmployee,
            'formula_used' => $selectedFormula['name'],
            'formula' => $selectedFormula['formula']
        ];
    }
    
    return [
        'success' => true,
        'results' => $results,
        'total_salary' => $totalSalary,
        'period' => ['from' => $dateFrom, 'to' => $dateTo],
        'formula' => $selectedFormula
    ];
}

function evaluateFormula($formula, $variables) {
    $expression = $formula;
    
    foreach ($variables as $key => $value) {
        $expression = preg_replace('/\b' . preg_quote($key) . '\b/', $value, $expression);
    }
    
    $expression = preg_replace('/[^0-9\+\-\*\/\(\)\.\s]/', '', $expression);
    
    try {
        eval('$result = ' . $expression . ';');
        return $result ?? 0;
    } catch (Exception $e) {
        return 0;
    }
}

try {
    switch ($action) {
        case 'publishToChannel':
            $result = publishToChannel();
            break;
            
        case 'getSalarySettings':
            $result = getSalarySettings();
            break;
            
        case 'saveSalarySettings':
            $result = saveSalarySettings($input['settings'] ?? []);
            break;
            
        case 'getSalaryFormulas':
            $result = getSalaryFormulas();
            break;
            
        case 'saveSalaryFormula':
            $result = saveSalaryFormula($input['formula'] ?? []);
            break;
            
        case 'calculateSalary':
            $result = calculateSalary($dateFrom, $dateTo, $input['formula'] ?? null);
            break;
            
       default:
    if ($employeeId) {
        $allTasks = getAllRelevantTasks($employeeId, $dateFrom, $dateTo);
        $formattedTasks = [];
        
        $currentYear = date('Y');
        $monthlyStats = getEmployeeMonthlyStats($employeeId, $currentYear);
        
        foreach ($allTasks as $task) {
            $formattedTasks[] = [
                'ID' => $task['id'] ?? '',
                'TITLE' => $task['title'] ?? 'Без названия',
                'CREATED_DATE' => $task['createdDate'] ?? '',
                'CLOSED_DATE' => $task['closedDate'] ?? '',
                'STATUS' => $task['status'] ?? '',
                'DESCRIPTION' => $task['description'] ?? '',
                'TIME_HOURS' => $task['TIME_HOURS'] ?? 0
            ];
        }
        
        $result = [
            'success' => true,
            'data' => $formattedTasks,
            'monthlyStats' => $monthlyStats, 
            'currentYear' => $currentYear    
        ];
    } else {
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
                    $allRelevantTasks = getAllRelevantTasks($id, $dateFrom, $dateTo);
                    
                    $totalTimeMinutes = 0;
                    $timeLogs = [];
                    
                    foreach ($allRelevantTasks as $task) {
                        $timeMinutes = $task['TIME_MINUTES'] ?? 0;
                        $timeHours = $task['TIME_HOURS'] ?? 0;
                        $totalTimeMinutes += $timeMinutes;
                        
                        if ($timeMinutes > 0) {
                            $timeLogs[] = [
                                'taskId' => $task['id'],
                                'title' => $task['title'] ?? 'Без названия',
                                'hours' => $timeHours
                            ];
                        }
                    }
                    
                    $employees[] = [
                        'ID' => $userData['ID'],
                        'NAME' => $userData['NAME'],
                        'LAST_NAME' => $userData['LAST_NAME'],
                        'TOTAL_TIME_HOURS' => round($totalTimeMinutes / 60, 1),
                        'TIME_LOGS' => $timeLogs
                    ];
                }
                
                $result = [
                    'success' => true,
                    'data' => $employees,
                    'statistics' => $statistics
                ];
            }
            break;
    }
    
    echo json_encode($result);
    
} catch (Exception $e) {
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}
?>