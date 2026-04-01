<?php
define('B24_WEBHOOK', 'https://crm.stella-pro.ru/rest/1722/4fz8acxcniwl0z3z/');
define('B24_PORTAL_URL', 'https://crm.stella-pro.ru');
define('CHAT_ID', 18798);
define('SALARY_DATA_FILE', __DIR__ . '/salary_data.json');
define('FORMULAS_DATA_FILE', __DIR__ . '/salary_formulas.json');
define('LAST_RELEASE_FILE', __DIR__ . '/last_release_date.txt');

$userConfigs = [
    1311 => [
        'EMPLOYEE_IDS' => [128, 5540, 5317],
        'PROJECT_IDS' => [1],
        'PROJECT_TYPES' => ['SYSADMIN' => [1]],
        'REPORT_DIR' => 'reports/sysadmin/',
        'REPORT_TYPE' => 'sysadmin'
    ],
	 128 => [
        'EMPLOYEE_IDS' => [128, 5540, 5317],
        'PROJECT_IDS' => [1],
        'PROJECT_TYPES' => ['SYSADMIN' => [1]],
        'REPORT_DIR' => 'reports/sysadmin/',
        'REPORT_TYPE' => 'sysadmin'
    ],
    5631 => [
        'EMPLOYEE_IDS' => [5084, 165, 5168, 1311, 5631, 6348, 7517],
        'PROJECT_IDS' => [62, 63],
        'PROJECT_TYPES' => [
            'C1C' => [62, 63],
            'WEB' => [64, 65, 69]
        ],
        'REPORT_DIR' => 'reports/development/',
        'REPORT_TYPE' => 'development'
    ],

	1311 => [
        'EMPLOYEE_IDS' => [5084, 165,  5168, 1311, 5631, 6348,3758, 7517],
        'PROJECT_IDS' => [62, 63],
        'PROJECT_TYPES' => [
            'C1C' => [62, 63],
            'WEB' => [64, 65, 69]
        ],
        'REPORT_DIR' => 'reports/development/',
        'REPORT_TYPE' => 'development'
    ],
		3758 => [
        'EMPLOYEE_IDS' => [5084, 165,3758, 5168, 1311, 5631, 6348, 7517],
        'PROJECT_IDS' => [62, 63],
        'PROJECT_TYPES' => [
            'C1C' => [62, 63],
            'WEB' => [64, 65, 69]
        ],
        'REPORT_DIR' => 'reports/development/',
        'REPORT_TYPE' => 'development'
    ],
	6348 => [
        'EMPLOYEE_IDS' => [5084, 165, 5168, 1311, 5631, 6348, 7517],
        'PROJECT_IDS' => [62, 63],
        'PROJECT_TYPES' => [
            'C1C' => [62, 63],
            'WEB' => [64, 65, 69]
        ],
        'REPORT_DIR' => 'reports/development/',
        'REPORT_TYPE' => 'development'
    ],
	7517 => [
        'EMPLOYEE_IDS' => [7517, 5084, 165, 5168, 1311, 5631, 6348],
        'PROJECT_IDS' => [62, 63],
        'PROJECT_TYPES' => [
            'C1C' => [62, 63],
            'WEB' => [64, 65, 69]
        ],
        'REPORT_DIR' => 'reports/development/',
        'REPORT_TYPE' => 'development'
    ],
	128 => [
        'EMPLOYEE_IDS' => [1311, 5631, 6348],
        'PROJECT_IDS' => [62, 63],
        'PROJECT_TYPES' => [
            'C1C' => [62, 63],
            'WEB' => [64, 65, 69]
        ],
        'REPORT_DIR' => 'reports/development/',
        'REPORT_TYPE' => 'development'
    ],
		128 => [
        'EMPLOYEE_IDS' => [5084, 165,3758, 5168, 1311, 5631, 6348, 7517, 5540],
        'PROJECT_IDS' => [62, 63],
        'PROJECT_TYPES' => [
            'C1C' => [62, 63],
            'WEB' => [64, 65, 69]
        ],
        'REPORT_DIR' => 'reports/development/',
        'REPORT_TYPE' => 'development'
    ]

];

require_once($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/main/include/prolog_before.php');
global $USER;

$currentUserId = 0;
if ($USER instanceof CUser && $USER->IsAuthorized()) {
    $currentUserId = $USER->GetID();
}

$config = isset($userConfigs[$currentUserId]) ? $userConfigs[$currentUserId] : $userConfigs['default'];

define('EMPLOYEE_IDS', $config['EMPLOYEE_IDS']);
define('PROJECT_IDS', $config['PROJECT_IDS']);
define('PROJECT_TYPES', $config['PROJECT_TYPES']);
define('REPORT_DIR', $config['REPORT_DIR']);
define('REPORT_TYPE', $config['REPORT_TYPE']);
define('DEFAULT_DATE_FROM', date('Y-m-01'));
define('DEFAULT_DATE_TO', date('Y-m-d'));

function callBitrix24API($method, $params = []) {
    $queryUrl = B24_WEBHOOK . $method;
    $queryData = http_build_query($params);
    
    $options = [
        'http' => [
            'header' => "Content-type: application/x-www-form-urlencoded\r\n",
            'method' => 'POST',
            'content' => $queryData,
            'timeout' => 30
        ],
    ];
    
    $context = stream_context_create($options);
    $response = @file_get_contents($queryUrl, false, $context);
    
    if ($response === FALSE) {
        return ['error' => 'API request failed'];
    }
    
    return json_decode($response, true);
}
?>