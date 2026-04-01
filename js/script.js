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

    const mainScreen = document.getElementById('mainScreen');
    const detailScreen = document.getElementById('detailScreen');
    const detailLoading = document.getElementById('detailLoading');
    const employeeInfo = document.getElementById('employeeInfo');
    const employeeName = document.getElementById('employeeName');
    const periodDates = document.getElementById('periodDates');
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
    fetch('last_release_date.txt')
        .then(response => {
            if (!response.ok) throw new Error('File not found');
            return response.text();
        })
        .then(lastReleaseDate => {
            lastReleaseDate = lastReleaseDate.trim();
            if (lastReleaseDate) {
                publishDateFrom.value = lastReleaseDate;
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

        showPublishStatus('Публикация задач в канал...', 'loading');

        fetch('api/handler.php', {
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
                showPublishStatus('Задачи успешно опубликованы в канал!', 'success');
                
                saveLastReleaseDate(publishTo);
                
                publishDateFrom.value = publishTo;
                publishDateTo.value = new Date().toISOString().split('T')[0];
                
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

    const params = {
        dateFrom: dateFrom.value,
        dateTo: dateTo.value
    };

    fetch('api/handler.php', {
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
                const statisticsHTML = displayStatistics(data);
                results.innerHTML = statisticsHTML;
                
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

    function displayResults(data) {
    if (!data || data.length === 0) {
        results.innerHTML += '<div class="error">Нет данных по сотрудникам для отображения</div>';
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
        const card = document.createElement('div');
        card.className = 'employee-card';

        const tasksWithTime = employee.TIME_LOGS ? employee.TIME_LOGS.length : 0;
        const totalIterations = employee.TOTAL_ITERATIONS || 0;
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
                        <div class="chart-main-value">${tasksWithTime}</div>
                        <div class="chart-main-label">выполнено задач</div>
                    </div>
                </div>
                
                <div class="stats-details">
                    <div class="stat-detail">
                        <div class="stat-detail-value">${tasksWithTime}</div>
                        <div class="stat-detail-label">Выполнено задач</div>
                    </div>
                    <div class="stat-detail">
                        <div class="stat-detail-value">${employee.TOTAL_TIME_HOURS}</div>
                        <div class="stat-detail-label">Часов работы</div>
                    </div>
                    <div class="stat-detail">
                        <div class="stat-detail-value" style="color: #dc3545;">${totalIterations}</div>
                        <div class="stat-detail-label">Итераций</div>
                    </div>
                </div>
                
                ${employee.TIME_LOGS && employee.TIME_LOGS.length > 0 ? `
                <div class="time-logs">
                    <strong>Учет времени:</strong>
                    ${employee.TIME_LOGS.map(log => `
                    <div class="time-log-item">
                          ${(log.iterations || 0) > 0 ? ` <span class="iteration-badge" style="background-color: #dc3545; color:#FFF;padding:5px;margin-right:5px;">!</span>` : ''}
                        <span class="task-title-clickable" onclick="openTaskInBitrix24(${log.taskId || log.ID})" title="Открыть задачу в Bitrix24">
                            ${escapeHtml(log.title)} - ${log.hours} ч
                        </span>
                    </div>
                    `).join('')}
                </div>
                ` : '<div class="time-logs">Нет данных по времени</div>'}
            </div>
        `;

        setTimeout(() => {
            createEmployeeChart(canvasId, tasksWithTime, employee.TOTAL_TIME_HOURS, totalIterations);
        }, 100);

        return card;
    }

    function createEmployeeChart(canvasId, tasksWithTime, totalHours, iterations) {
        const ctx = document.getElementById(canvasId).getContext('2d');

        const dataValues = [
            tasksWithTime,
            totalHours,
            iterations
        ];

        new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: ['Задач выполнено', 'Часов работы', 'Итерации'],
                datasets: [{
                    data: dataValues,
                    backgroundColor: [
                        '#007bff',
                        '#28a745',
                        '#dc3545'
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
                    legend: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            label: function (context) {
                                const label = context.label || '';
                                const value = context.raw || 0;
                                return `${label}: ${value}`;
                            }
                        }
                    }
                },
                animation: {
                    animateScale: true,
                    animateRotate: true
                }
            }
        });
    }

    function showError(message) {
        results.innerHTML = `<div class="error">${escapeHtml(message)}</div>`;
    }

    window.showEmployeeDetails = function (employeeId, firstName, lastName, dateFrom, dateTo) {
        mainScreen.style.display = 'none';
        detailScreen.style.display = 'block';

        detailLoading.style.display = 'block';
        employeeInfo.style.display = 'none';
        tasksContent.innerHTML = '';

        employeeName.textContent = `${firstName} ${lastName}`;
        periodDates.textContent = `${dateFrom} - ${dateTo}`;
        loadEmployeeTasks(employeeId, dateFrom, dateTo);
    };

    window.showMainScreen = function () {
        detailScreen.style.display = 'none';
        mainScreen.style.display = 'block';
    };

    function loadEmployeeTasks(employeeId, dateFrom, dateTo) {
        fetch('ajax_handler.php', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                employeeId: employeeId,
                dateFrom: dateFrom,
                dateTo: dateTo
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

                    if (!data.monthlyStats || data.monthlyStats.length === 0) {
                        console.warn('No monthly stats data available');
                    }

                    tasksContent.innerHTML = renderTasksDetails(data.data, data.monthlyStats, data.currentYear);
                } else {
                    tasksContent.innerHTML = `<div class="error">${escapeHtml(data.error || 'Ошибка')}</div>`;
                }
            })
            .catch(error => {
                detailLoading.style.display = 'none';
                tasksContent.innerHTML = `<div class="error">Ошибка загрузки: ${escapeHtml(error.message)}</div>`;
            });
    }
	function displayStatistics(data) {
    if (!data || !data.statistics) {
        return '';
    }

    const stats = data.statistics;
    
    return `
        <div class="statistics-container">
            <div class="statistics-section">
                <h3>Статистика по 1С разработке</h3>
                <div class="statistics-grid">
                    <div class="statistic-item">
                        <div class="statistic-value">${stats.c1cReceived || 0}</div>
                        <div class="statistic-label">Поступило задач</div>
                    </div>
                    <div class="statistic-item">
                        <div class="statistic-value">${stats.c1cCompleted || 0}</div>
                        <div class="statistic-label">Выполнено задач</div>
                    </div>
                </div>
            </div>
            
            <div class="statistics-section">
                <h3>Статистика по Web разработке</h3>
                <div class="statistics-grid">
                    <div class="statistic-item">
                        <div class="statistic-value">${stats.webReceived || 0}</div>
                        <div class="statistic-label">Поступило задач</div>
                    </div>
                    <div class="statistic-item">
                        <div class="statistic-value">${stats.webCompleted || 0}</div>
                        <div class="statistic-label">Выполнено задач</div>
                    </div>
                </div>
            </div>
        </div>
    `;
}
    function renderTasksDetails(tasks, monthlyStats, currentYear) {
        if (!tasks || tasks.length === 0) {
            return '<div class="no-tasks">Нет задач за выбранный период</div>';
        }

        const onControl = tasks.filter(task => task.STATUS == 4);
        const completed = tasks.filter(task => task.STATUS == 5);
        const otherStatus = tasks.filter(task => task.STATUS != 4 && task.STATUS != 5);

        const tasksWithTime = tasks.filter(task => task.TIME_HOURS > 0).length;
        const totalIterations = tasks.reduce((sum, task) => sum + (task.ITERATIONS || 0), 0);

        const formatDate = (dateString) => {
            if (!dateString) return 'Не указана';
            const date = new Date(dateString);
            return isNaN(date.getTime()) ? 'Некорректная дата' : date.toLocaleDateString('ru-RU');
        };

        const renderTaskList = (taskList, showTime = true) => {
            if (taskList.length === 0) {
                return '<div class="task-item empty">Нет задач</div>';
            }

            return taskList.map(task => `
                <div class="task-item" onclick="openTaskInBitrix24(${task.ID})" title="Открыть задачу в Bitrix24">
                    <div class="task-title">${escapeHtml(task.TITLE)}</div>
                    <div class="task-meta">
                        <span>Создана: ${formatDate(task.CREATED_DATE)}</span>
                        ${task.CLOSED_DATE ? `<span>Завершена: ${formatDate(task.CLOSED_DATE)}</span>` : ''}
                        ${showTime && task.TIME_HOURS > 0 ? `<span class="task-time">Затрачено времени: ${task.TIME_HOURS} ч</span>` : ''}
                        ${(task.ITERATIONS || 0) > 0 ? `<span class="iteration-badge">Итераций: ${task.ITERATIONS}</span>` : ''}
                        ${task.STATUS == 4 ? '<span class="status-badge">На контроле</span>' : ''}
                        ${task.STATUS == 5 ? '<span class="status-badge completed">Завершена</span>' : ''}
                    </div>
                    ${task.DESCRIPTION ? `<div class="task-description">${escapeHtml(task.DESCRIPTION.substring(0, 100))}${task.DESCRIPTION.length > 100 ? '...' : ''}</div>` : ''}
                </div>
            `).join('');
        };

        const totalTime = tasks.reduce((sum, task) => sum + (task.TIME_HOURS || 0), 0);

        const html = `
            <div class="tasks-summary">
                <div class="total-time">Общее время по задачам: <strong>${totalTime.toFixed(1)} ч</strong></div>
                <div class="tasks-count">Задач с учтённым временем: <strong>${tasksWithTime}</strong></div>
                <div class="tasks-total">Всего задач в периоде: <strong>${tasks.length}</strong></div>
                <div class="tasks-iterations">Общее количество итераций: <strong>${totalIterations}</strong></div>
            </div>

            <div class="monthly-chart-section">
                <h3>Статистика за ${currentYear} год</h3>
                <div class="chart-container-large">
                    <canvas id="monthlyChart"></canvas>
                </div>
            </div>

            <div class="tasks-table-container">
                <table class="tasks-split-table">
                    <tbody>
                        <tr>
                            <td>
                                <div class="tasks-column">
                                    <h3>На контроле (${onControl.length})</h3>
                                    <div class="tasks-list">
                                        ${renderTaskList(onControl)}
                                    </div>
                                </div>
                            </td>
                            <td>
                                <div class="tasks-column">
                                    <h3>Выполнена (${completed.length})</h3>
                                    <div class="tasks-list">
                                        ${renderTaskList(completed)}
                                    </div>
                                </div>
                            </td>
                        </tr>
                        ${otherStatus.length > 0 ? `
                        <tr>
                            <td colspan="2">
                                <div class="tasks-column">
                                    <h3>Другие статусы (${otherStatus.length})</h3>
                                    <div class="tasks-list">
                                        ${renderTaskList(otherStatus)}
                                    </div>
                                </div>
                            </td>
                        </tr>
                        ` : ''}
                    </tbody>
                </table>
            </div>`;

        setTimeout(() => {
            if (monthlyStats && monthlyStats.length > 0) {
                createMonthlyChart(monthlyStats, currentYear);
            } else {
                console.error('Monthly stats not available for chart');
            }
        }, 100);

        return html;
    }

    function createMonthlyChart(monthlyStats, currentYear) {
        const canvas = document.getElementById('monthlyChart');
        if (!canvas) {
            console.error('Canvas element monthlyChart not found');
            return;
        }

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
});