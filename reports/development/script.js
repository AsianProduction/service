document.addEventListener('DOMContentLoaded', function () {
    const loadBtn = document.getElementById('loadData');
    const publishBtn = document.getElementById('publishToChannel');
    const confirmPublishBtn = document.getElementById('confirmPublish');
    const cancelPublishBtn = document.getElementById('cancelPublish');
    const publishForm = document.getElementById('publishForm');
    const publishStatus = document.getElementById('publishStatus');
    
    const dateFrom = document.getElementById('dateFrom');
    const dateTo = document.getElementById('dateTo');
    const publishDateFrom = document.getElementById('publishDateFrom');
    const publishDateTo = document.getElementById('publishDateTo');
    
    const results = document.getElementById('results');
    const loading = document.getElementById('loading');
    const statisticsContainer = document.getElementById('statisticsContainer');

    const mainScreen = document.getElementById('mainScreen');
    const detailScreen = document.getElementById('detailScreen');
    const detailLoading = document.getElementById('detailLoading');
    const employeeInfo = document.getElementById('employeeInfo');
    const employeeName = document.getElementById('employeeName');
    const periodDates = document.getElementById('periodDates');
    const employeeStats = document.getElementById('employeeStats');
    const tasksContent = document.getElementById('tasksContent');

    if (!loadBtn || !publishBtn || !dateFrom || !dateTo || !results || !loading) {
        console.error('Не найдены необходимые элементы DOM');
        return;
    }

    loadLastReleaseDate();

    loadBtn.addEventListener('click', loadData);
    publishBtn.addEventListener('click', showPublishForm);
    confirmPublishBtn.addEventListener('click', publishToChannel);
    cancelPublishBtn.addEventListener('click', hidePublishForm);

    function showPublishForm() {
        publishForm.style.display = 'block';
        publishStatus.style.display = 'none';
    }

    function hidePublishForm() {
        publishForm.style.display = 'none';
        publishStatus.style.display = 'none';
    }

    function loadLastReleaseDate() {
        fetch('reports/development/handler.php', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                action: 'getLastReleaseDate'
            })
        })
        .then(response => response.json())
        .then(data => {
            if (data.success && data.last_release_date) {
                publishDateFrom.value = data.last_release_date;
            } else {
                publishDateFrom.value = new Date().toISOString().split('T')[0].substring(0, 8) + '01';
            }
            publishDateTo.value = new Date().toISOString().split('T')[0];
        })
        .catch(error => {
            console.log('No last release file, using default dates');
            publishDateFrom.value = new Date().toISOString().split('T')[0].substring(0, 8) + '01';
            publishDateTo.value = new Date().toISOString().split('T')[0];
        });
    }

    function publishToChannel() {
        const publishFrom = publishDateFrom.value;
        const publishTo = publishDateTo.value;

        if (!publishFrom || !publishTo) {
            showPublishStatus('Заполните обе даты', 'error');
            return;
        }

        showPublishStatus('Публикация релиза в канал...', 'loading');

        fetch('reports/development/handler.php', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                action: 'publishToChannel',
                dateFrom: publishFrom,
                dateTo: publishTo
            })
        })
        .then(response => {
            if (!response.ok) throw new Error('HTTP error: ' + response.status);
            return response.json();
        })
        .then(data => {
            if (data.success) {
                showPublishStatus('Релиз успешно опубликован в канал!', 'success');
                
                dateFrom.value = publishTo;
                dateTo.value = new Date().toISOString().split('T')[0];
                
                setTimeout(() => {
                    hidePublishForm();
                }, 3000);
            } else {
                showPublishStatus('Ошибка: ' + (data.error || 'Неизвестная ошибка'), 'error');
            }
        })
        .catch(error => {
            showPublishStatus('Ошибка публикации: ' + error.message, 'error');
        });
    }

    function showPublishStatus(message, type) {
        publishStatus.style.display = 'block';
        publishStatus.innerHTML = message;
        publishStatus.className = `publish-status ${type}`;
    }

    function loadData() {
        loading.style.display = 'block';
        results.innerHTML = '';
        statisticsContainer.innerHTML = '';

        const params = {
            dateFrom: dateFrom.value,
            dateTo: dateTo.value
        };

        fetch('reports/development/handler.php', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(params)
        })
        .then(response => {
            if (!response.ok) throw new Error('HTTP error: ' + response.status);
            return response.json();
        })
        .then(data => {
            loading.style.display = 'none';
            if (data.success) {
                displayStatistics(data.statistics);
                displayResults(data.data, data.monthlyNormHours);
            } else {
                showError(data.error || 'Ошибка сервера');
            }
        })
        .catch(error => {
            loading.style.display = 'none';
            showError('Ошибка: ' + error.message);
        });
    }

    function displayStatistics(stats) {
        if (!stats) return '';
        
        let html = '<div class="statistics-grid">';
        
        if (stats.C1CReceived !== undefined) {
            html += `
                <div class="statistic-item">
                    <div class="statistic-value">${stats.C1CReceived || 0}</div>
                    <div class="statistic-label">1С поступило</div>
                </div>
                <div class="statistic-item">
                    <div class="statistic-value">${stats.C1CCompleted || 0}</div>
                    <div class="statistic-label">1С выполнено</div>
                </div>
            `;
        }
        
        if (stats.WEBReceived !== undefined) {
            html += `
                <div class="statistic-item">
                    <div class="statistic-value">${stats.WEBReceived || 0}</div>
                    <div class="statistic-label">Web поступило</div>
                </div>
                <div class="statistic-item">
                    <div class="statistic-value">${stats.WEBCompleted || 0}</div>
                    <div class="statistic-label">Web выполнено</div>
                </div>
            `;
        }
        
        html += '</div>';
        statisticsContainer.innerHTML = html;
    }

    function displayResults(data, monthlyNormHours) {
        if (!data || data.length === 0) {
            results.innerHTML = '<div class="error">Нет данных по сотрудникам</div>';
            return;
        }

        const container = document.createElement('div');
        container.className = 'employees-container';

        data.forEach(employee => {
            const employeeCard = createEmployeeCard(employee, monthlyNormHours);
            container.appendChild(employeeCard);
        });

        results.appendChild(container);
    }

    function createEmployeeCard(employee, monthlyNormHours) {
        const tasksWithTime = employee.REGULAR_TIME_LOGS ? employee.REGULAR_TIME_LOGS.length : 0;
        const bonusTasks = employee.BONUS_TIME_LOGS ? employee.BONUS_TIME_LOGS.length : 0;
        const totalRegularHours = employee.REGULAR_TIME_HOURS || 0;
        const totalBonusHours = employee.BONUS_TIME_HOURS || 0;
        const totalHours = employee.TOTAL_TIME_HOURS || 0;
        const normPercentage = Math.min(100, Math.round((totalRegularHours / monthlyNormHours) * 100));
        const canvasId = `chart-${employee.ID}`;

        const card = document.createElement('div');
        card.className = 'employee-card';

        let timeLogsHtml = '';
        
        if (employee.REGULAR_TIME_LOGS && employee.REGULAR_TIME_LOGS.length > 0) {
            timeLogsHtml += '<div class="time-logs regular"><strong>Обычные задачи:</strong>';
            employee.REGULAR_TIME_LOGS.forEach(log => {
                timeLogsHtml += `
                    <div class="time-log-item">
                        <span class="task-title-clickable" onclick="openTaskInBitrix24(${log.taskId})" title="Открыть задачу в Bitrix24">
                            ${escapeHtml(log.title)} - ${log.hours} ч
                        </span>
                    </div>
                `;
            });
            timeLogsHtml += '</div>';
        }
        
        if (employee.BONUS_TIME_LOGS && employee.BONUS_TIME_LOGS.length > 0) {
            timeLogsHtml += '<div class="time-logs bonus"><strong>Дополнительные часы (Дежурство/Обновление 1С):</strong>';
            employee.BONUS_TIME_LOGS.forEach(log => {
                timeLogsHtml += `
                    <div class="time-log-item bonus">
                        <span class="task-title-clickable" onclick="openTaskInBitrix24(${log.taskId})" title="Открыть задачу в Bitrix24">
                            ${escapeHtml(log.title)} - ${log.hours} ч
                        </span>
                    </div>
                `;
            });
            timeLogsHtml += '</div>';
        }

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
                        <div class="chart-main-value">${totalRegularHours}</div>
                        <div class="chart-main-label">из ${monthlyNormHours} ч</div>
                        <div class="chart-percentage">${normPercentage}%</div>
                    </div>
                </div>
                
                <div class="stats-details">
                    <div class="stat-detail">
                        <div class="stat-detail-value">${employee.TASKS_COUNT || 0}</div>
                        <div class="stat-detail-label">Всего задач</div>
                    </div>
                    <div class="stat-detail">
                        <div class="stat-detail-value">${totalRegularHours}</div>
                        <div class="stat-detail-label">Обычные часы</div>
                    </div>
                    <div class="stat-detail">
                        <div class="stat-detail-value">${totalBonusHours}</div>
                        <div class="stat-detail-label">Доп. часы</div>
                    </div>
                    <div class="stat-detail">
                        <div class="stat-detail-value">${totalHours}</div>
                        <div class="stat-detail-label">Всего часов</div>
                    </div>
                    <div class="stat-detail">
                        <div class="stat-detail-value">${employee.COMPLETION_RATE || 0}%</div>
                        <div class="stat-detail-label">Выполнено задач</div>
                    </div>
                </div>
                
                ${timeLogsHtml || '<div class="time-logs">Нет данных по времени</div>'}
            </div>
        `;

        setTimeout(() => {
            createEmployeeChart(canvasId, normPercentage, totalRegularHours, monthlyNormHours);
        }, 100);

        return card;
    }

    function createEmployeeChart(canvasId, normPercentage, totalHours, monthlyNormHours) {
        const ctx = document.getElementById(canvasId).getContext('2d');
        
        if (!window.chartInstances) {
            window.chartInstances = {};
        }
        
        if (window.chartInstances[canvasId]) {
            window.chartInstances[canvasId].destroy();
        }
        
        window.chartInstances[canvasId] = new Chart(ctx, {
            type: 'doughnut',
            data: {
                datasets: [{
                    data: [normPercentage, 100 - normPercentage],
                    backgroundColor: ['#007bff', '#e9ecef'],
                    borderWidth: 0,
                    cutout: '65%'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                rotation: -90,
                circumference: 360,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: function (context) {
                                const label = context.datasetIndex === 0 ? 'Выполнено' : 'Осталось';
                                if (context.datasetIndex === 0) {
                                    return `${label}: ${totalHours} ч (${normPercentage}% от нормы)`;
                                } else {
                                    const remainingHours = Math.max(0, monthlyNormHours - totalHours);
                                    const remainingPercentage = 100 - normPercentage;
                                    return `${label}: ${remainingHours} ч (${remainingPercentage}% от нормы)`;
                                }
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

    function loadEmployeeDetails(employeeId, dateFromValue, dateToValue) {
        fetch('reports/development/handler.php', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                employeeId: employeeId,
                dateFrom: dateFromValue,
                dateTo: dateToValue
            })
        })
        .then(response => {
            if (!response.ok) throw new Error('HTTP error: ' + response.status);
            return response.json();
        })
        .then(data => {
            detailLoading.style.display = 'none';

            if (data.success) {
                employeeInfo.style.display = 'block';
                displayEmployeeMonthlyStats(data.monthlyStats, data.currentYear);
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

    function displayEmployeeMonthlyStats(monthlyStats, currentYear) {
        if (!monthlyStats || monthlyStats.length === 0) return;
        
        const html = `
            <div class="monthly-chart-section">
                <h3>Статистика за ${currentYear} год</h3>
                <div class="chart-container-large">
                    <canvas id="monthlyChart"></canvas>
                </div>
            </div>
        `;
        
        employeeStats.innerHTML = html;
        
        setTimeout(() => {
            createMonthlyChart(monthlyStats, currentYear);
        }, 100);
    }

    function createMonthlyChart(monthlyStats, currentYear) {
        const canvas = document.getElementById('monthlyChart');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (canvas.chart) {
            canvas.chart.destroy();
        }

        const months = monthlyStats.map(stat => stat.month_name);
        const hours = monthlyStats.map(stat => stat.hours);
        const maxHours = Math.max(...hours);
        const suggestedMax = maxHours < 50 ? 50 : Math.ceil(maxHours / 10) * 10 + 10;

        canvas.chart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: months,
                datasets: [{
                    label: `Часы работы (${currentYear} год)`,
                    data: hours,
                    backgroundColor: 'rgba(54, 162, 235, 0.6)',
                    borderColor: 'rgba(54, 162, 235, 1)',
                    borderWidth: 2,
                    borderRadius: 4,
                    borderSkipped: false,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                    },
                    tooltip: {
                        callbacks: {
                            label: function (context) {
                                return `Часы: ${context.raw}`;
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        title: {
                            display: true,
                            text: 'Часы'
                        },
                        suggestedMax: suggestedMax
                    },
                    x: {
                        title: {
                            display: true,
                            text: 'Месяцы'
                        }
                    }
                },
                animation: {
                    duration: 1000,
                    easing: 'easeInOutQuart'
                }
            }
        });
    }

    function renderTasksDetails(tasks) {
        if (!tasks || tasks.length === 0) {
            return '<div class="no-tasks">Нет задач за выбранный период</div>';
        }

        const tasksWithTime = tasks.filter(task => task.TOTAL_TIME_HOURS > 0);
        const tasksWithoutTime = tasks.filter(task => task.TOTAL_TIME_HOURS <= 0);
        const regularTasks = tasks.filter(task => task.REGULAR_TIME_HOURS > 0);
        const bonusTasks = tasks.filter(task => task.BONUS_TIME_HOURS > 0);
        const totalRegularHours = tasks.reduce((sum, task) => sum + (task.REGULAR_TIME_HOURS || 0), 0);
        const totalBonusHours = tasks.reduce((sum, task) => sum + (task.BONUS_TIME_HOURS || 0), 0);
        const totalHours = totalRegularHours + totalBonusHours;

        const formatDate = (dateString) => {
            if (!dateString) return 'Не указана';
            const date = new Date(dateString);
            return isNaN(date.getTime()) ? 'Некорректная дата' : date.toLocaleDateString('ru-RU');
        };

        const renderTaskList = (taskList, showTime = true) => {
            if (taskList.length === 0) {
                return '<div class="task-item empty">Нет задач</div>';
            }

            return taskList.map(task => {
                let timeDisplay = '';
                if (showTime) {
                    const parts = [];
                    if (task.REGULAR_TIME_HOURS > 0) {
                        parts.push(`Обычные: ${task.REGULAR_TIME_HOURS} ч`);
                    }
                    if (task.BONUS_TIME_HOURS > 0) {
                        parts.push(`Доп: ${task.BONUS_TIME_HOURS} ч`);
                    }
                    timeDisplay = parts.length > 0 ? `<span class="task-time">${parts.join(' | ')}</span>` : '';
                }
                
                return `
                    <div class="task-item ${task.BONUS_TIME_HOURS > 0 ? 'bonus-task' : ''}" onclick="openTaskInBitrix24(${task.ID})" title="Открыть задачу в Bitrix24">
                        <div class="task-title">${escapeHtml(task.TITLE)}</div>
                        <div class="task-meta">
                            <span>Создана: ${formatDate(task.CREATED_DATE)}</span>
                            ${task.CLOSED_DATE ? `<span>Завершена: ${formatDate(task.CLOSED_DATE)}</span>` : ''}
                            ${timeDisplay}
                            ${task.STATUS == 4 ? '<span class="status-badge">На контроле</span>' : ''}
                            ${task.STATUS == 5 ? '<span class="status-badge completed">Завершена</span>' : ''}
                        </div>
                        ${task.DESCRIPTION ? `<div class="task-description">${escapeHtml(task.DESCRIPTION.substring(0, 100))}${task.DESCRIPTION.length > 100 ? '...' : ''}</div>` : ''}
                    </div>
                `;
            }).join('');
        };

        const html = `
            <div class="tasks-summary">
                <div class="total-time">Обычные часы: <strong>${totalRegularHours.toFixed(1)} ч</strong></div>
                <div class="total-time">Дополнительные часы: <strong>${totalBonusHours.toFixed(1)} ч</strong></div>
                <div class="total-time">Общее время: <strong>${totalHours.toFixed(1)} ч</strong></div>
                <div class="tasks-count">Задач с обычным временем: <strong>${regularTasks.length}</strong></div>
                <div class="tasks-count">Задач с доп. временем: <strong>${bonusTasks.length}</strong></div>
                <div class="tasks-total">Всего задач в периоде: <strong>${tasks.length}</strong></div>
            </div>

            <div class="tasks-table-container">
                <table class="tasks-split-table">
                    <tbody>
                        <tr>
                            <td>
                                <div class="tasks-column">
                                    <h3>С учётом времени (${tasksWithTime.length})</h3>
                                    <div class="tasks-list">
                                        ${renderTaskList(tasksWithTime, true)}
                                    </div>
                                </div>
                            </td>
                            <td>
                                <div class="tasks-column">
                                    <h3>Без учёта времени (${tasksWithoutTime.length})</h3>
                                    <div class="tasks-list">
                                        ${renderTaskList(tasksWithoutTime, false)}
                                    </div>
                                </div>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>`;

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