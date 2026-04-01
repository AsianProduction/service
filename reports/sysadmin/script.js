document.addEventListener('DOMContentLoaded', function () {
    const loadBtn = document.getElementById('loadData');
    const dateFrom = document.getElementById('dateFrom');
    const dateTo = document.getElementById('dateTo');
    const results = document.getElementById('results');
    const loading = document.getElementById('loading');
    const combinedStatsContainer = document.getElementById('combinedStatsContainer');

    const mainScreen = document.getElementById('mainScreen');
    const detailScreen = document.getElementById('detailScreen');
    const detailLoading = document.getElementById('detailLoading');
    const employeeInfo = document.getElementById('employeeInfo');
    const employeeName = document.getElementById('employeeName');
    const periodDates = document.getElementById('periodDates');
    const employeeStats = document.getElementById('employeeStats');
    const tasksContent = document.getElementById('tasksContent');

    if (!loadBtn || !dateFrom || !dateTo || !results || !loading) {
        console.error('Не найдены необходимые элементы DOM');
        return;
    }

    loadBtn.addEventListener('click', loadData);

    function loadData() {
        loading.style.display = 'block';
        results.innerHTML = '';
        combinedStatsContainer.innerHTML = '';

        const formData = new FormData();
        formData.append('dateFrom', dateFrom.value);
        formData.append('dateTo', dateTo.value);

        fetch('reports/sysadmin/handler.php', {
            method: 'POST',
            body: formData
        })
            .then(response => {
                if (!response.ok) throw new Error('HTTP error: ' + response.status);
                return response.json();
            })
            .then(data => {
                loading.style.display = 'none';
                if (data.success) {
                    displayCombinedStats(data.statistics);
                    displayResults(data.data);
                } else {
                    showError(data.error || 'Ошибка сервера');
                }
            })
            .catch(error => {
                loading.style.display = 'none';
                showError('Ошибка: ' + error.message);
            });
    }

    function loadEmployeeDetails(employeeId, dateFromValue, dateToValue) {
        const formData = new FormData();
        formData.append('employeeId', employeeId);
        formData.append('dateFrom', dateFromValue);
        formData.append('dateTo', dateToValue);

        fetch('reports/sysadmin/handler.php', {
            method: 'POST',
            body: formData
        })
            .then(response => {
                if (!response.ok) throw new Error('HTTP error: ' + response.status);
                return response.json();
            })
            .then(data => {
                detailLoading.style.display = 'none';
                if (data.success) {
                    employeeInfo.style.display = 'block';
                    displayEmployeeStats(data.stats);
                    tasksContent.innerHTML = renderTasksDetails(data.data);
                } else {
                    tasksContent.innerHTML = `<div class="error">${escapeHtml(data.error || 'Ошибка')}</div>`;
                }
            })
            .catch(error => {
                detailLoading.style.display = 'none';
                tasksContent.innerHTML = `<div class="error">Ошибка загрузки: ${escapeHtml(error.message)}</div>`;
            });
    }

    async function loadCreatorTasks(creatorId, creatorName, dateFromValue, dateToValue) {
        try {
            const formData = new FormData();
            formData.append('topCreatorId', creatorId);
            formData.append('dateFrom', dateFromValue);
            formData.append('dateTo', dateToValue);

            const response = await fetch('reports/sysadmin/handler.php', {
                method: 'POST',
                body: formData
            });
            
            if (!response.ok) throw new Error('HTTP error: ' + response.status);
            
            const data = await response.json();
            
            if (data.success) {
                return renderCreatorTasksDetails(data.data, creatorName);
            } else {
                return `<div class="error">${escapeHtml(data.error || 'Ошибка')}</div>`;
            }
        } catch (error) {
            return `<div class="error">Ошибка загрузки: ${escapeHtml(error.message)}</div>`;
        }
    }

    function displayCombinedStats(stats) {
        if (!stats) return '';

        let topCreatorsHtml = '';
        if (stats.topCreators && stats.topCreators.length > 0) {
            topCreatorsHtml = `
                <div class="top-creators-section">
                    <h4>🏆 Топ-5 постановщиков</h4>
                    <div class="top-creators-list">
                        ${stats.topCreators.map((creator, index) => `
                            <div class="top-creator-item" data-creator-id="${creator.id}">
                                <div class="creator-main-info" onclick="toggleCreatorTasks(${creator.id}, '${escapeHtml(creator.name)}', '${escapeHtml(dateFrom.value)}', '${escapeHtml(dateTo.value)}')">
                                    <span class="creator-rank">${index + 1}.</span>
                                    <span class="creator-name">${escapeHtml(creator.name)}</span>
                                    <span class="creator-count">${creator.taskCount}</span>
                                </div>
                                <div class="creator-tasks-container" id="creator-tasks-${creator.id}" style="display: none;"></div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        const html = `
            <div class="combined-stats">
                <div class="statistics-grid">
                    <div class="statistic-item">
                        <div class="statistic-value">${stats.totalTasks || 0}</div>
                        <div class="statistic-label">Всего задач</div>
                    </div>
                    <div class="statistic-item">
                        <div class="statistic-value" style="color: #28a745;">${stats.completedTasks || 0}</div>
                        <div class="statistic-label">Выполнено</div>
                    </div>
                    <div class="statistic-item">
                        <div class="statistic-value" style="color: #17a2b8;">${stats.onTimeTasks || 0}</div>
                        <div class="statistic-label">В срок</div>
                    </div>
                    <div class="statistic-item">
                        <div class="statistic-value" style="color: #dc3545;">${stats.overdueTasks || 0}</div>
                        <div class="statistic-label">Просрочено</div>
                    </div>
                    <div class="statistic-item">
                        <div class="statistic-value">${stats.completionRate || 0}%</div>
                        <div class="statistic-label">Выполнено</div>
                    </div>
                    <div class="statistic-item">
                        <div class="statistic-value">${stats.onTimeRate || 0}%</div>
                        <div class="statistic-label">В срок</div>
                    </div>
                </div>
                ${topCreatorsHtml}
            </div>
        `;

        combinedStatsContainer.innerHTML = html;

        const style = document.createElement('style');
        style.textContent = `
            .combined-stats {
                display: flex;
                flex-direction: column;
                gap: 20px;
            }
            .top-creators-section {
                background: white;
                border-radius: 8px;
                padding: 15px;
                box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            }
            .top-creators-section h4 {
                margin-top: 0;
                margin-bottom: 12px;
                font-size: 16px;
                color: #333;
            }
            .top-creators-list {
                display: flex;
                flex-direction: column;
                gap: 8px;
            }
            .top-creator-item {
                display: flex;
                flex-direction: column;
                padding: 8px 10px;
                background: #f8f9fa;
                border-radius: 6px;
                font-size: 14px;
                cursor: pointer;
            }
            .creator-main-info {
                display: flex;
                align-items: center;
            }
            .creator-rank {
                font-weight: bold;
                color: #495057;
                margin-right: 10px;
                min-width: 20px;
            }
            .creator-name {
                flex: 1;
                color: #2c3e50;
            }
            .creator-count {
                background: #28a745;
                color: white;
                padding: 2px 8px;
                border-radius: 12px;
                font-size: 12px;
                font-weight: 600;
                margin-right: 10px;
            }
            .creator-tasks-container {
                margin-top: 10px;
                padding-top: 10px;
                border-top: 1px solid #dee2e6;
            }
            .creator-task-item {
                padding: 8px;
                background: white;
                border-radius: 4px;
                margin-bottom: 6px;
                border-left: 3px solid #007bff;
            }
            .creator-task-title {
                font-weight: 500;
                margin-bottom: 4px;
                color: #2c3e50;
                text-decoration: none;
                display: block;
                cursor: pointer;
            }
            .creator-task-title:hover {
                text-decoration: underline;
                color: #0056b3;
            }
            .creator-task-meta {
                display: flex;
                flex-direction: column;
                gap: 2px;
                font-size: 12px;
                color: #6c757d;
            }
            .creator-task-meta span {
                display: block;
            }
            .creator-task-status {
                display: inline-block;
                padding: 2px 6px;
                border-radius: 3px;
                font-size: 11px;
                font-weight: 600;
            }
            .creator-task-status.completed {
                background-color: #d4edda;
                color: #155724;
            }
            .creator-task-status.overdue {
                background-color: #f8d7da;
                color: #721c24;
            }
            .creator-task-status.active {
                background-color: #fff3cd;
                color: #856404;
            }
            .loading-small {
                padding: 10px;
                text-align: center;
                color: #6c757d;
                font-size: 12px;
            }
            .creator-header {
                font-weight: 600;
                margin-bottom: 8px;
                color: #2c3e50;
                font-size: 13px;
            }
            .top-creator-item:hover {
                background: #e9ecef;
            }
        `;
        document.head.appendChild(style);
    }

    window.toggleCreatorTasks = async function(creatorId, creatorName, dateFromValue, dateToValue) {
        const container = document.getElementById(`creator-tasks-${creatorId}`);
        const creatorItem = document.querySelector(`.top-creator-item[data-creator-id="${creatorId}"]`);
        
        if (container.style.display === 'none') {
            container.innerHTML = '<div class="loading-small">Загрузка задач...</div>';
            container.style.display = 'block';
            
            const tasksHtml = await loadCreatorTasks(creatorId, creatorName, dateFromValue, dateToValue);
            container.innerHTML = tasksHtml;
        } else {
            container.style.display = 'none';
        }
    };

    function renderCreatorTasksDetails(tasks, creatorName) {
        if (!tasks || tasks.length === 0) {
            return '<div class="no-tasks">Нет задач</div>';
        }

        const formatDate = (dateString) => {
            if (!dateString) return 'Не указана';
            try {
                const date = new Date(dateString);
                return isNaN(date.getTime()) ? 'Некорректная дата' : date.toLocaleDateString('ru-RU');
            } catch (e) {
                return 'Ошибка даты';
            }
        };

        const tasksHtml = tasks.map(task => {
            let statusClass = 'active';
            let statusText = 'В работе';
            
            if (task.IS_COMPLETED) {
                if (task.IS_ON_TIME) {
                    statusClass = 'completed';
                    statusText = 'Выполнена в срок';
                } else {
                    statusClass = 'overdue';
                    statusText = 'Выполнена с опозданием';
                }
            } else if (task.IS_OVERDUE) {
                statusClass = 'overdue';
                statusText = 'Просрочена';
            }
            
            return `
            <div class="creator-task-item">
                <a href="javascript:void(0);" class="creator-task-title" onclick="openTaskInBitrix24(${task.ID})" title="Открыть задачу в Bitrix24">
                    ${escapeHtml(task.TITLE || 'Без названия')}
                </a>
                <div class="creator-task-meta">
                    <span>Создана: ${formatDate(task.CREATED_DATE)}</span>
                    ${task.DEADLINE ? `<span>Срок: ${formatDate(task.DEADLINE)}</span>` : ''}
                    ${task.CLOSED_DATE ? `<span>Завершена: ${formatDate(task.CLOSED_DATE)}</span>` : ''}
                    <span><span class="creator-task-status ${statusClass}">${statusText}</span></span>
                </div>
            </div>
            `;
        }).join('');

        return `
            <div class="creator-header">Задачи постановщика: ${escapeHtml(creatorName)}</div>
            <div class="creator-tasks-list">${tasksHtml}</div>
        `;
    }

    function displayResults(data) {
        if (!data || data.length === 0) {
            results.innerHTML = '<div class="error">Нет данных по сотрудникам</div>';
            return;
        }

        const container = document.createElement('div');
        container.className = 'employees-container';

        data.forEach(employee => {
            const employeeCard = createEmployeeCard(employee);
            container.appendChild(employeeCard);
        });

        results.appendChild(container);
    }

    function createEmployeeCard(employee) {
        const stats = employee.STATS || {};
        const card = document.createElement('div');
        card.className = 'employee-card';

        const onTimePercent = stats.onTimeRate || 0;
        const canvasId = `chart-${employee.ID}`;

        card.innerHTML = `
            <div class="employee-header">
                <div class="employee-name">
                    ${escapeHtml(employee.NAME)} ${escapeHtml(employee.LAST_NAME)}
                </div>
                <button class="detail-btn"
                    onclick="showEmployeeDetails(${employee.ID}, '${escapeHtml(employee.NAME)}', '${escapeHtml(employee.LAST_NAME)}', '${escapeHtml(dateFrom.value)}', '${escapeHtml(dateTo.value)}')">
                    Подробнее
                </button>
            </div>
            
            <div class="employee-content">
                <div class="chart-container">
                    <canvas id="${canvasId}"></canvas>
                    <div class="chart-overlay">
                        <div class="chart-main-value">${onTimePercent}%</div>
                        <div class="chart-main-label">в срок</div>
                    </div>
                </div>
                
                <div class="stats-details">
                    <div class="stat-detail">
                        <div class="stat-detail-value">${stats.totalTasks || 0}</div>
                        <div class="stat-detail-label">Всего задач</div>
                    </div>
                    <div class="stat-detail">
                        <div class="stat-detail-value" style="color: #28a745;">${stats.completedTasks || 0}</div>
                        <div class="stat-detail-label">Выполнено</div>
                    </div>
                    <div class="stat-detail">
                        <div class="stat-detail-value" style="color: #17a2b8;">${stats.onTimeTasks || 0}</div>
                        <div class="stat-detail-label">В срок</div>
                    </div>
                </div>
            </div>
        `;

        setTimeout(() => {
            createEmployeeChart(canvasId, stats);
        }, 100);

        return card;
    }

    function createEmployeeChart(canvasId, stats) {
        const ctx = document.getElementById(canvasId).getContext('2d');
        const completed = stats.completedTasks || 0;
        const total = stats.totalTasks || 1;
        const completedPercent = total > 0 ? (completed / total) * 100 : 0;
        const pendingPercent = 100 - completedPercent;

        new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: ['Выполнено', 'Не выполнено'],
                datasets: [{
                    data: [completedPercent, pendingPercent],
                    backgroundColor: [
                        '#28a745',
                        '#e9ecef'
                    ],
                    borderWidth: 2,
                    borderColor: '#ffffff',
                    cutout: '65%'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: function (context) {
                                return `${context.label}: ${context.raw.toFixed(1)}%`;
                            }
                        }
                    }
                }
            }
        });
    }

    window.showEmployeeDetails = function (employeeId, firstName, lastName, dateFromValue, dateToValue) {
        mainScreen.style.display = 'none';
        detailScreen.style.display = 'block';

        detailLoading.style.display = 'block';
        employeeInfo.style.display = 'none';
        tasksContent.innerHTML = '';
        employeeStats.innerHTML = '';

        employeeName.textContent = `${firstName} ${lastName}`;
        periodDates.textContent = `${dateFromValue} - ${dateToValue}`;
        loadEmployeeDetails(employeeId, dateFromValue, dateToValue);
    };

    window.showMainScreen = function () {
        detailScreen.style.display = 'none';
        mainScreen.style.display = 'block';
    };

    function displayEmployeeStats(stats) {
        if (!stats) return;

        const html = `
            <div class="employee-stats-grid">
                <div class="employee-stat">
                    <div class="employee-stat-value">${stats.totalTasks || 0}</div>
                    <div class="employee-stat-label">Всего задач</div>
                </div>
                <div class="employee-stat">
                    <div class="employee-stat-value" style="color: #28a745;">${stats.completedTasks || 0}</div>
                    <div class="employee-stat-label">Выполнено</div>
                </div>
                <div class="employee-stat">
                    <div class="employee-stat-value" style="color: #17a2b8;">${stats.onTimeTasks || 0}</div>
                    <div class="employee-stat-label">В срок</div>
                </div>
                <div class="employee-stat">
                    <div class="employee-stat-value" style="color: #dc3545;">${stats.overdueTasks || 0}</div>
                    <div class="employee-stat-label">Просрочено</div>
                </div>
                <div class="employee-stat">
                    <div class="employee-stat-value">${stats.completionRate || 0}%</div>
                    <div class="employee-stat-label">Выполнено</div>
                </div>
                <div class="employee-stat">
                    <div class="employee-stat-value">${stats.onTimeRate || 0}%</div>
                    <div class="employee-stat-label">В срок</div>
                </div>
            </div>
        `;

        employeeStats.innerHTML = html;
    }

    function renderTasksDetails(tasks) {
        if (!tasks || tasks.length === 0) {
            return '<div class="no-tasks">Нет задач за выбранный период</div>';
        }

        const completedTasks = tasks.filter(task => task.IS_COMPLETED);
        const activeTasks = tasks.filter(task => !task.IS_COMPLETED);

        const formatDate = (dateString) => {
            if (!dateString) return 'Не указана';
            try {
                const date = new Date(dateString);
                return isNaN(date.getTime()) ? 'Некорректная дата' : date.toLocaleDateString('ru-RU');
            } catch (e) {
                return 'Ошибка даты';
            }
        };

        const renderTaskList = (taskList, title) => {
            if (taskList.length === 0) {
                return `<div class="task-group">
                    <h4>${title}</h4>
                    <div class="no-tasks">Нет задач</div>
                </div>`;
            }

            const tasksHtml = taskList.map(task => {
                return `
                <div class="task-item" onclick="openTaskInBitrix24(${task.ID})" title="Открыть задачу в Bitrix24">
                    <div class="task-title">${escapeHtml(task.TITLE || 'Без названия')}</div>
                    <div class="task-meta">
                        <span>Создана: ${formatDate(task.CREATED_DATE)}</span>
                        ${task.DEADLINE ? `<span>Срок: ${formatDate(task.DEADLINE)}</span>` : ''}
                        ${task.CLOSED_DATE ? `<span>Завершена: ${formatDate(task.CLOSED_DATE)}</span>` : ''}
                        ${task.IS_COMPLETED ?
                        (task.IS_ON_TIME ?
                            '<span class="status-badge completed-on-time">В срок</span>' :
                            '<span class="status-badge completed-late">С опозданием</span>') :
                        (task.IS_OVERDUE ?
                            '<span class="status-badge overdue">Просрочена</span>' :
                            '<span class="status-badge active">В работе</span>')
                    }
                    </div>
                </div>
                `;
            }).join('');

            return `<div class="task-group">
                <h4>${title} (${taskList.length})</h4>
                <div class="tasks-list">${tasksHtml}</div>
            </div>`;
        };

        const html = `
            <div class="tasks-container">
                ${renderTaskList(completedTasks, 'Выполненные задачи')}
                ${renderTaskList(activeTasks, 'Активные задачи')}
            </div>
        `;

        return html;
    }

    window.openTaskInBitrix24 = function (taskId) {
        const taskUrl = `https://${window.location.host}/company/personal/user/1311/tasks/task/view/${taskId}/`;
        window.open(taskUrl, '_blank');
    };

    window.escapeHtml = function (str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    };

    function showError(message) {
        results.innerHTML = `<div class="error">${escapeHtml(message)}</div>`;
    }
});