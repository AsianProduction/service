document.addEventListener('DOMContentLoaded', function() {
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
    const testApiBtn = document.getElementById('testApi');
    const apiUrlInput = document.getElementById('apiUrl');
    const postmanResult = document.getElementById('postmanResult');
    
    loadLastReleaseDate();
    
    if (loadBtn) loadBtn.addEventListener('click', loadData);
    if (publishBtn) publishBtn.addEventListener('click', showPublishForm);
    if (confirmPublishBtn) confirmPublishBtn.addEventListener('click', publishToChannel);
    if (cancelPublishBtn) cancelPublishBtn.addEventListener('click', hidePublishForm);
    if (testApiBtn) testApiBtn.addEventListener('click', testApi);
    
    window.escapeHtml = function(str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    };
    
    window.openTaskInBitrix24 = function(taskId) {
        const taskUrl = `https://crm.stella-pro.ru/company/personal/user/1311/tasks/task/view/${taskId}/`;
        window.open(taskUrl, '_blank');
    };
    
    window.showMainScreen = function() {
        detailScreen.style.display = 'none';
        mainScreen.style.display = 'block';
    };
    
    window.showEmployeeDetails = function(employeeId, firstName, lastName, dateFrom, dateTo) {
        mainScreen.style.display = 'none';
        detailScreen.style.display = 'block';
        detailLoading.style.display = 'block';
        employeeInfo.style.display = 'none';
        tasksContent.innerHTML = '';
        employeeName.textContent = `${firstName} ${lastName}`;
        periodDates.textContent = `${dateFrom} - ${dateTo}`;
        loadEmployeeTasks(employeeId, dateFrom, dateTo);
    };
    
    window.showAnalytics = function() {
        document.getElementById('analyticsSection').style.display = 'block';
        document.getElementById('salarySection').style.display = 'none';
    };
    
    window.showSalaryModule = function() {
        document.getElementById('analyticsSection').style.display = 'none';
        document.getElementById('salarySection').style.display = 'block';
        showSalarySettings();
        loadSalarySettings();
        loadSalaryFormulas();
    };
    
    window.showSalarySettings = function() {
        document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
        document.querySelector('.tab-btn:nth-child(1)').classList.add('active');
        document.getElementById('salarySettingsTab').classList.add('active');
    };
    
    window.showSalaryCalculation = function() {
        document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
        document.querySelector('.tab-btn:nth-child(2)').classList.add('active');
        document.getElementById('salaryCalculationTab').classList.add('active');
        const today = new Date();
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
        const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        document.getElementById('calcDateFrom').value = formatDate(firstDay);
        document.getElementById('calcDateTo').value = formatDate(lastDay);
        document.getElementById('workingDaysNorm').value = 21;
    };
    
    window.showSalaryFormulas = function() {
        document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
        document.querySelector('.tab-btn:nth-child(3)').classList.add('active');
        document.getElementById('salaryFormulasTab').classList.add('active');
    };
    
    function formatDate(date) {
        return date.toISOString().split('T')[0];
    }
    
    function loadLastReleaseDate() {
        fetch('last_release_date.txt')
            .then(response => {
                if (!response.ok) throw new Error('File not found');
                return response.text();
            })
            .then(lastReleaseDate => {
                lastReleaseDate = lastReleaseDate.trim();
                if (lastReleaseDate && publishDateFrom) {
                    publishDateFrom.value = lastReleaseDate;
                } else if (publishDateFrom) {
                    publishDateFrom.value = new Date().toISOString().split('T')[0].substring(0, 8) + '01';
                }
                if (publishDateTo) {
                    publishDateTo.value = new Date().toISOString().split('T')[0];
                }
            })
            .catch(error => {
                if (publishDateFrom) {
                    publishDateFrom.value = new Date().toISOString().split('T')[0].substring(0, 8) + '01';
                }
                if (publishDateTo) {
                    publishDateTo.value = new Date().toISOString().split('T')[0];
                }
            });
    }
    
    function showPublishForm() {
        publishForm.style.display = 'block';
        publishStatus.style.display = 'none';
    }
    
    function hidePublishForm() {
        publishForm.style.display = 'none';
        publishStatus.style.display = 'none';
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
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'publishToChannel',
                dateFrom: publishFrom,
                dateTo: publishTo
            })
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                showPublishStatus('Задачи успешно опубликованы в канал!', 'success');
                publishDateFrom.value = publishTo;
                publishDateTo.value = new Date().toISOString().split('T')[0];
                dateFrom.value = publishTo;
                dateTo.value = new Date().toISOString().split('T')[0];
                setTimeout(() => hidePublishForm(), 3000);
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
        publishStatus.textContent = message;
        publishStatus.className = 'publish-status ' + (type === 'success' ? 'status-success' : type === 'error' ? 'status-error' : '');
    }
    
    function loadData() {
        loading.style.display = 'block';
        results.innerHTML = '';
        
        fetch('api/handler.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                dateFrom: dateFrom.value,
                dateTo: dateTo.value
            })
        })
        .then(response => response.json())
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
    
    function displayStatistics(data) {
        if (!data || !data.statistics) return '';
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
        const canvasId = `chart-${employee.ID}`;
        card.innerHTML = `
            <div class="employee-header">
                <div class="employee-name">${escapeHtml(employee.NAME)} ${escapeHtml(employee.LAST_NAME)}</div>
                <button class="detail-btn" onclick="showEmployeeDetails(${employee.ID}, '${escapeHtml(employee.NAME)}', '${escapeHtml(employee.LAST_NAME)}', '${escapeHtml(dateFrom.value)}', '${escapeHtml(dateTo.value)}')">Подробнее</button>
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
                </div>
                ${employee.TIME_LOGS && employee.TIME_LOGS.length > 0 ? `
                <div class="time-logs">
                    <strong>Учет времени:</strong>
                    ${employee.TIME_LOGS.map(log => `
                    <div class="time-log-item">
                        <span class="task-title-clickable" onclick="openTaskInBitrix24(${log.taskId})" title="Открыть задачу в Bitrix24">
                            ${escapeHtml(log.title)} - ${log.hours} ч
                        </span>
                    </div>
                    `).join('')}
                </div>
                ` : '<div class="time-logs">Нет данных по времени</div>'}
            </div>
        `;
        setTimeout(() => {
            createEmployeeChart(canvasId, tasksWithTime, employee.TOTAL_TIME_HOURS);
        }, 100);
        return card;
    }
    
    function createEmployeeChart(canvasId, tasksWithTime, totalHours) {
        const ctx = document.getElementById(canvasId).getContext('2d');
        new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: ['Задач выполнено', 'Часов работы'],
                datasets: [{
                    data: [tasksWithTime, totalHours],
                    backgroundColor: ['#007bff', '#28a745'],
                    borderWidth: 2,
                    borderColor: '#ffffff',
                    cutout: '65%'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: { legend: { display: false } }
            }
        });
    }
    
    function showError(message) {
        results.innerHTML = `<div class="error">${escapeHtml(message)}</div>`;
    }
    
    function loadEmployeeTasks(employeeId, dateFrom, dateTo) {
        fetch('api/handler.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                employeeId: employeeId,
                dateFrom: dateFrom,
                dateTo: dateTo
            })
        })
        .then(response => response.json())
        .then(data => {
            detailLoading.style.display = 'none';
            if (data.success) {
                employeeInfo.style.display = 'block';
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
    
    function renderTasksDetails(tasks, monthlyStats, currentYear) {
        if (!tasks || tasks.length === 0) {
            return '<div class="no-tasks">Нет задач за выбранный период</div>';
        }
        const onControl = tasks.filter(task => task.STATUS == 4);
        const completed = tasks.filter(task => task.STATUS == 5);
        const otherStatus = tasks.filter(task => task.STATUS != 4 && task.STATUS != 5);
        const tasksWithTime = tasks.filter(task => task.TIME_HOURS > 0).length;
        const totalTime = tasks.reduce((sum, task) => sum + (task.TIME_HOURS || 0), 0);
        const formatDate = (dateString) => {
            if (!dateString) return 'Не указана';
            const date = new Date(dateString);
            return isNaN(date.getTime()) ? 'Некорректная дата' : date.toLocaleDateString('ru-RU');
        };
        const renderTaskList = (taskList, showTime = true) => {
            if (taskList.length === 0) return '<div class="task-item empty">Нет задач</div>';
            return taskList.map(task => `
                <div class="task-item" onclick="openTaskInBitrix24(${task.ID})" title="Открыть задачу в Bitrix24">
                    <div class="task-title">${escapeHtml(task.TITLE)}</div>
                    <div class="task-meta">
                        <span>Создана: ${formatDate(task.CREATED_DATE)}</span>
                        ${task.CLOSED_DATE ? `<span>Завершена: ${formatDate(task.CLOSED_DATE)}</span>` : ''}
                        ${showTime && task.TIME_HOURS > 0 ? `<span class="task-time">Затрачено времени: ${task.TIME_HOURS} ч</span>` : ''}
                        ${task.STATUS == 4 ? '<span class="status-badge">На контроле</span>' : ''}
                        ${task.STATUS == 5 ? '<span class="status-badge completed">Завершена</span>' : ''}
                    </div>
                    ${task.DESCRIPTION ? `<div class="task-description">${escapeHtml(task.DESCRIPTION.substring(0, 100))}${task.DESCRIPTION.length > 100 ? '...' : ''}</div>` : ''}
                </div>
            `).join('');
        };
        const html = `
            <div class="tasks-summary">
                <div class="total-time">Общее время по задачам: <strong>${totalTime.toFixed(1)} ч</strong></div>
                <div class="tasks-count">Задач с учтённым временем: <strong>${tasksWithTime}</strong></div>
                <div class="tasks-total">Всего задач в периоде: <strong>${tasks.length}</strong></div>
            </div>
            ${monthlyStats && monthlyStats.length > 0 ? `
            <div class="monthly-chart-section">
                <h3>Статистика за ${currentYear} год</h3>
                <div class="chart-container-large">
                    <canvas id="monthlyChart"></canvas>
                </div>
            </div>
            ` : ''}
            <div class="tasks-table-container">
                <table class="tasks-split-table">
                    <tbody>
                        <tr>
                            <td>
                                <div class="tasks-column">
                                    <h3>На контроле (${onControl.length})</h3>
                                    <div class="tasks-list">${renderTaskList(onControl)}</div>
                                </div>
                            </td>
                            <td>
                                <div class="tasks-column">
                                    <h3>Выполнена (${completed.length})</h3>
                                    <div class="tasks-list">${renderTaskList(completed)}</div>
                                </div>
                            </td>
                        </tr>
                        ${otherStatus.length > 0 ? `
                        <tr>
                            <td colspan="2">
                                <div class="tasks-column">
                                    <h3>Другие статусы (${otherStatus.length})</h3>
                                    <div class="tasks-list">${renderTaskList(otherStatus)}</div>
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
            }
        }, 100);
        return html;
    }
    
    function createMonthlyChart(monthlyStats, currentYear) {
        const canvas = document.getElementById('monthlyChart');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (canvas.chart) canvas.chart.destroy();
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
                    legend: { display: true, position: 'top' },
                    tooltip: {
                        callbacks: { label: function (context) { return `Часы: ${context.raw}`; } }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        title: { display: true, text: 'Часы' },
                        suggestedMax: suggestedMax
                    },
                    x: { title: { display: true, text: 'Месяцы' } }
                },
                animation: { duration: 1000, easing: 'easeInOutQuart' }
            }
        });
    }
    
    function loadSalarySettings() {
        fetch('api/handler.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'getSalarySettings' })
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                renderSalarySettings(data.settings || {});
            } else {
                document.getElementById('salarySettingsContainer').innerHTML = 
                    `<div class="error">${escapeHtml(data.error || 'Ошибка загрузки настроек')}</div>`;
            }
        })
        .catch(error => {
            document.getElementById('salarySettingsContainer').innerHTML = 
                '<div class="error">Ошибка загрузки настроек: ' + escapeHtml(error.message) + '</div>';
        });
    }
    
    function renderSalarySettings(settings) {
        fetch('api/handler.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                dateFrom: new Date().toISOString().split('T')[0],
                dateTo: new Date().toISOString().split('T')[0]
            })
        })
        .then(response => response.json())
        .then(employeesData => {
            if (employeesData.success && employeesData.data) {
                let html = '';
                const employees = employeesData.data || [];
                const webDeveloperIds = [1311, 5631, 6348];
                const c1cDeveloperIds = [5084, 165, 5805, 5168];
                const c1cEmployees = employees.filter(emp => {
                    const empId = parseInt(emp.ID || emp.id || 0);
                    return c1cDeveloperIds.includes(empId);
                });
                const webEmployees = employees.filter(emp => {
                    const empId = parseInt(emp.ID || emp.id || 0);
                    return webDeveloperIds.includes(empId);
                });
                const otherEmployees = employees.filter(emp => {
                    const empId = parseInt(emp.ID || emp.id || 0);
                    return !c1cDeveloperIds.includes(empId) && !webDeveloperIds.includes(empId);
                });
                if (c1cEmployees.length > 0) {
                    html += `<div class="department-section"><h4>1С Направление (${c1cEmployees.length})</h4>`;
                    c1cEmployees.forEach(employee => {
                        html += renderEmployeeSettingsCard(employee, settings[employee.ID] || {});
                    });
                    html += `</div>`;
                }
                if (webEmployees.length > 0) {
                    html += `<div class="department-section"><h4>Web Направление (${webEmployees.length})</h4>`;
                    webEmployees.forEach(employee => {
                        html += renderEmployeeSettingsCard(employee, settings[employee.ID] || {});
                    });
                    html += `</div>`;
                }
                if (otherEmployees.length > 0) {
                    html += `<div class="department-section"><h4>Другие сотрудники (${otherEmployees.length})</h4>`;
                    otherEmployees.forEach(employee => {
                        html += renderEmployeeSettingsCard(employee, settings[employee.ID] || {});
                    });
                    html += `</div>`;
                }
                if (employees.length === 0) {
                    html = '<div class="alert alert-info">Нет данных о сотрудниках</div>';
                }
                document.getElementById('salarySettingsContainer').innerHTML = html;
            } else {
                document.getElementById('salarySettingsContainer').innerHTML = 
                    '<div class="error">Не удалось загрузить список сотрудников</div>';
            }
        })
        .catch(error => {
            document.getElementById('salarySettingsContainer').innerHTML = 
                '<div class="error">Ошибка загрузки сотрудников: ' + escapeHtml(error.message) + '</div>';
        });
    }
    
    function renderEmployeeSettingsCard(employee, employeeSettings) {
        const employeeId = employee.ID || employee.id || 0;
        const employeeName = escapeHtml(employee.NAME || employee.name || 'Неизвестно');
        const employeeLastName = escapeHtml(employee.LAST_NAME || employee.last_name || '');
        let department = employee.DEPARTMENT || employee.department || '';
        if (!department) {
            if ([1311, 5631, 6348].includes(parseInt(employeeId))) {
                department = 'Web';
            } else if ([5084, 165, 5805, 5168].includes(parseInt(employeeId))) {
                department = '1C';
            } else {
                department = 'Другой';
            }
        }
        const customFields = [];
        for (const [key, value] of Object.entries(employeeSettings)) {
            if (!['fixed_salary', 'bonus', 'kpi', 'penalty', 'position', 'hourly_rate', 
                  'bonus_comment', 'kpi_comment', 'penalty_comment'].includes(key)) {
                customFields.push({ key, value: String(value) });
            }
        }
        return `
            <div class="employee-settings-card" data-employee-id="${employeeId}">
                <div class="employee-card-header">
                    <h4>${employeeName} ${employeeLastName}</h4>
                    <span class="employee-department">${escapeHtml(department)}</span>
                </div>
                <div class="salary-fields-grid">
                    <div class="form-group">
                        <label>Должность:</label>
                        <input type="text" class="salary-field" data-field="position" 
                               value="${escapeHtml(employeeSettings.position || '')}" 
                               placeholder="Разработчик">
                    </div>
                    <div class="form-group">
                        <label>Оклад (руб):</label>
                        <input type="number" class="salary-field" data-field="fixed_salary" 
                               value="${employeeSettings.fixed_salary || 0}" 
                               step="1000" min="0">
                    </div>
                    <div class="form-group">
                        <label>Ставка/час (руб):</label>
                        <input type="number" class="salary-field" data-field="hourly_rate" 
                               value="${employeeSettings.hourly_rate || 0}" 
                               step="50" min="0">
                    </div>
                    <div class="form-group">
                        <label>Премия (руб):</label>
                        <input type="number" class="salary-field" data-field="bonus" 
                               value="${employeeSettings.bonus || 0}" 
                               step="1000" min="0">
                        <input type="text" class="bonus-comment" 
                               placeholder="Комментарий к премии"
                               value="${escapeHtml(employeeSettings.bonus_comment || '')}">
                    </div>
                    <div class="form-group">
                        <label>KPI (руб):</label>
                        <input type="number" class="salary-field" data-field="kpi" 
                               value="${employeeSettings.kpi || 0}" 
                               step="1000" min="0">
                        <input type="text" class="kpi-comment" 
                               placeholder="Комментарий к KPI"
                               value="${escapeHtml(employeeSettings.kpi_comment || '')}">
                    </div>
                    <div class="form-group">
                        <label>Штрафы (руб):</label>
                        <input type="number" class="salary-field" data-field="penalty" 
                               value="${employeeSettings.penalty || 0}" 
                               step="500" min="0">
                        <input type="text" class="penalty-comment" 
                               placeholder="Комментарий к штрафу"
                               value="${escapeHtml(employeeSettings.penalty_comment || '')}">
                    </div>
                    ${customFields.map(field => `
                    <div class="form-group custom-field" style="grid-column: span 2;">
                        <label>${escapeHtml(field.key)}:</label>
                        <div style="display: flex; gap: 5px;">
                            <input type="text" class="salary-field custom-field-value" 
                                   data-field="${escapeHtml(field.key)}" 
                                   value="${escapeHtml(field.value)}">
                            <button type="button" class="remove-field-btn" 
                                    onclick="removeCustomField(this, ${employeeId}, '${escapeHtml(field.key)}')">×</button>
                        </div>
                    </div>
                    `).join('')}
                    <div class="form-group" style="grid-column: 1 / -1;">
                        <div style="display: flex; gap: 10px; margin-top: 10px;">
                            <input type="text" id="newFieldKey_${employeeId}" 
                                   placeholder="Название дополнительного поля" style="flex: 1;">
                            <input type="text" id="newFieldValue_${employeeId}" 
                                   placeholder="Значение" style="flex: 1;">
                            <button type="button" class="add-field-btn" 
                                    onclick="addCustomField(${employeeId})">Добавить поле</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
    
    window.addCustomField = function(employeeId) {
        const keyInput = document.getElementById(`newFieldKey_${employeeId}`);
        const valueInput = document.getElementById(`newFieldValue_${employeeId}`);
        if (!keyInput.value.trim()) {
            alert('Введите название поля');
            return;
        }
        const container = document.querySelector(`[data-employee-id="${employeeId}"] .salary-fields-grid`);
        const newField = document.createElement('div');
        newField.className = 'form-group custom-field';
        newField.innerHTML = `
            <label>${escapeHtml(keyInput.value)}:</label>
            <div style="display: flex; gap: 5px;">
                <input type="text" class="salary-field custom-field-value" data-field="${escapeHtml(keyInput.value)}" value="${escapeHtml(valueInput.value)}">
                <button type="button" class="remove-field-btn" onclick="removeCustomField(this, ${employeeId}, '${escapeHtml(keyInput.value)}')">×</button>
            </div>
        `;
        container.insertBefore(newField, container.querySelector('.form-group[style*="grid-column"]'));
        keyInput.value = '';
        valueInput.value = '';
    };
    
    window.removeCustomField = function(button, employeeId, fieldName) {
        if (confirm('Удалить это поле?')) {
            button.closest('.custom-field').remove();
        }
    };
    
    window.saveSalarySettings = function() {
        const employeeCards = document.querySelectorAll('.employee-settings-card');
        const settings = {};
        employeeCards.forEach(card => {
            const employeeId = card.dataset.employeeId;
            const fields = card.querySelectorAll('.salary-field');
            const bonusComment = card.querySelector('.bonus-comment');
            const kpiComment = card.querySelector('.kpi-comment');
            const penaltyComment = card.querySelector('.penalty-comment');
            settings[employeeId] = {};
            fields.forEach(field => {
                const fieldName = field.dataset.field;
                const fieldValue = field.type === 'number' ? parseFloat(field.value) || 0 : field.value;
                settings[employeeId][fieldName] = fieldValue;
            });
            if (bonusComment) settings[employeeId]['bonus_comment'] = bonusComment.value;
            if (kpiComment) settings[employeeId]['kpi_comment'] = kpiComment.value;
            if (penaltyComment) settings[employeeId]['penalty_comment'] = penaltyComment.value;
        });
        fetch('api/handler.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'saveSalarySettings',
                settings: settings
            })
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                alert('Настройки сохранены успешно!');
            } else {
                alert('Ошибка сохранения настроек: ' + (data.error || ''));
            }
        })
        .catch(error => {
            alert('Ошибка: ' + error.message);
        });
    };
    
    window.clearMonthlyFields = function() {
        if (confirm('Очистить все поля бонусов, KPI и штрафов? Это действие нельзя отменить.')) {
            const employeeCards = document.querySelectorAll('.employee-settings-card');
            employeeCards.forEach(card => {
                const bonusInput = card.querySelector('input[data-field="bonus"]');
                const kpiInput = card.querySelector('input[data-field="kpi"]');
                const penaltyInput = card.querySelector('input[data-field="penalty"]');
                const bonusComment = card.querySelector('.bonus-comment');
                const kpiComment = card.querySelector('.kpi-comment');
                const penaltyComment = card.querySelector('.penalty-comment');
                if (bonusInput) bonusInput.value = 0;
                if (kpiInput) kpiInput.value = 0;
                if (penaltyInput) penaltyInput.value = 0;
                if (bonusComment) bonusComment.value = '';
                if (kpiComment) kpiComment.value = '';
                if (penaltyComment) penaltyComment.value = '';
            });
            alert('Поля очищены. Не забудьте сохранить изменения!');
        }
    };
    
    window.calculateSalary = function() {
        const dateFrom = document.getElementById('calcDateFrom').value;
        const dateTo = document.getElementById('calcDateTo').value;
        const workingDaysNorm = parseInt(document.getElementById('workingDaysNorm').value) || 21;
        if (!dateFrom || !dateTo) {
            alert('Укажите период для расчета');
            return;
        }
        if (!workingDaysNorm || workingDaysNorm < 1 || workingDaysNorm > 31) {
            alert('Укажите корректную норму рабочих дней (1-31)');
            return;
        }
        const resultsContainer = document.getElementById('salaryResults');
        resultsContainer.innerHTML = '<div class="loading">Расчет зарплаты...</div>';
        fetch('api/handler.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'calculateSalary',
                dateFrom: dateFrom,
                dateTo: dateTo,
                workingDaysNorm: workingDaysNorm
            })
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                processSalaryData(data);
            } else {
                resultsContainer.innerHTML = `<div class="error">Ошибка: ${escapeHtml(data.error || 'Неизвестная ошибка')}</div>`;
            }
        })
        .catch(error => {
            resultsContainer.innerHTML = `<div class="error">Ошибка: ${escapeHtml(error.message)}</div>`;
        });
    };
    
    function processSalaryData(data) {
        const webDeveloperIds = [1311, 5631, 6348];
        const c1cDeveloperIds = [5084, 165, 5805, 5168];
        const allResults = data.results || [];
        const c1cResults = [];
        const webResults = [];
        let c1cTotal = 0;
        let webTotal = 0;
        allResults.forEach(result => {
            const employeeId = parseInt(result.employee_id || result.id || 0);
            if (webDeveloperIds.includes(employeeId)) {
                webResults.push(result);
                webTotal += result.total_salary || 0;
            } else if (c1cDeveloperIds.includes(employeeId)) {
                c1cResults.push(result);
                c1cTotal += result.total_salary || 0;
            }
        });
        const c1cTotals = calculateDepartmentTotals(c1cResults);
        const webTotals = calculateDepartmentTotals(webResults);
        data.c1c_results = c1cResults;
        data.web_results = webResults;
        data.c1c_total = c1cTotal;
        data.web_total = webTotal;
        data.totals = data.totals || {};
        data.totals.c1c_totals = c1cTotals;
        data.totals.web_totals = webTotals;
        renderSalaryResults(data);
    }
    
    function calculateDepartmentTotals(results) {
        const totals = {
            salary_fact: 0,
            bonus_fact: 0,
            kpi: 0,
            penalty: 0,
            total: 0,
            fot_deviation: 0
        };
        if (results && results.length > 0) {
            results.forEach(result => {
                totals.salary_fact += result.salary_fact || 0;
                totals.bonus_fact += result.bonus_fact || 0;
                totals.kpi += result.variables?.kpi || 0;
                totals.penalty += result.variables?.penalty || 0;
                totals.total += result.total_salary || 0;
            });
            const totalPlanned = results.reduce((sum, result) => 
                sum + (result.variables?.fixed_salary || 0) + (result.variables?.bonus || 0), 0);
            const totalActual = totals.salary_fact + totals.bonus_fact;
            if (totalPlanned > 0) {
                totals.fot_deviation = ((totalActual - totalPlanned) / totalPlanned) * 100;
            }
        }
        return totals;
    }
    
    function renderSalaryResults(data) {
        if (!data || !data.period) {
            document.getElementById('salaryResults').innerHTML = 
                '<div class="error">Ошибка: Некорректные данные от сервера</div>';
            return;
        }
        const totals = data.totals || {};
        const c1cTotals = totals.c1c_totals || {
            salary_fact: 0,
            bonus_fact: 0,
            kpi: 0,
            penalty: 0,
            total: 0,
            fot_deviation: 0
        };
        const webTotals = totals.web_totals || {
            salary_fact: 0,
            bonus_fact: 0,
            kpi: 0,
            penalty: 0,
            total: 0,
            fot_deviation: 0
        };
        const overall = totals.overall || {
            salary_fact: 0,
            bonus_fact: 0,
            kpi: 0,
            penalty: 0,
            salary_fact_percent: 0,
            bonus_fact_percent: 0,
            kpi_percent: 0,
            penalty_percent: 0
        };
        let html = `
            <div class="calculation-summary">
                <div class="summary-card">
                    <h3>Период расчета</h3>
                    <p>${data.period.from || ''} - ${data.period.to || ''}</p>
                    <p><strong>Норма рабочих дней:</strong> ${data.workingDaysNorm || 21}</p>
                </div>
                <div class="summary-card">
                    <h3>Общие итоги</h3>
                    <p><strong>Общая сумма:</strong> ${(data.total_salary || 0).toLocaleString('ru-RU')} руб.</p>
                    <p><strong>ФОТ отклонение:</strong> ${(data.fot_deviation || 0).toFixed(2)}%</p>
                </div>
                <div class="summary-card">
                    <h3>По направлениям</h3>
                    <p><strong>1С отдел:</strong> ${(data.c1c_total || 0).toLocaleString('ru-RU')} руб.</p>
                    <p><strong>Web отдел:</strong> ${(data.web_total || 0).toLocaleString('ru-RU')} руб.</p>
                </div>
            </div>
            <div class="salary-tables-container">
                <div class="salary-table-section">
                    <h3>1С Направление (${data.c1c_results?.length || 0})</h3>
                    ${renderSalaryTable(data.c1c_results || [], c1cTotals)}
                </div>
                <div class="salary-table-section">
                    <h3>Web Направление (${data.web_results?.length || 0})</h3>
                    ${renderSalaryTable(data.web_results || [], webTotals)}
                </div>
            </div>
            <div class="overall-totals">
                <h3>Сводные итоги по всем отделам</h3>
                <table class="overall-totals-table">
                    <thead>
                        <tr>
                            <th>Показатель</th>
                            <th>Сумма</th>
                            <th>% от ФОТ</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td><strong>Оклад факт:</strong></td>
                            <td>${overall.salary_fact.toLocaleString('ru-RU')} руб.</td>
                            <td>${overall.salary_fact_percent}%</td>
                        </tr>
                        <tr>
                            <td><strong>Премия факт:</strong></td>
                            <td>${overall.bonus_fact.toLocaleString('ru-RU')} руб.</td>
                            <td>${overall.bonus_fact_percent}%</td>
                        </tr>
                        <tr>
                            <td><strong>KPI:</strong></td>
                            <td>${overall.kpi.toLocaleString('ru-RU')} руб.</td>
                            <td>${overall.kpi_percent}%</td>
                        </tr>
                        <tr>
                            <td><strong>Штрафы:</strong></td>
                            <td>${overall.penalty.toLocaleString('ru-RU')} руб.</td>
                            <td>${overall.penalty_percent}%</td>
                        </tr>
                        <tr class="total-row">
                            <td><strong>Итого к выплате:</strong></td>
                            <td><strong>${(data.total_salary || 0).toLocaleString('ru-RU')} руб.</strong></td>
                            <td><strong>100%</strong></td>
                        </tr>
                        <tr class="deviation-row">
                            <td><strong>Отклонение по ФОТ:</strong></td>
                            <td colspan="2"><strong>${(data.fot_deviation || 0).toFixed(2)}%</strong></td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <div class="action-buttons">
                <button onclick="exportSalaryToExcel()" class="btn btn-primary">Экспорт в Excel</button>
                <button onclick="generateSalaryReport()" class="btn btn-secondary">Сформировать отчет</button>
                <button onclick="window.print()" class="btn btn-print">Распечатать</button>
            </div>
        `;
        document.getElementById('salaryResults').innerHTML = html;
    }
    
    function renderSalaryTable(results, totals) {
        if (!results || results.length === 0) {
            return '<p>Нет данных для отображения</p>';
        }
        return `
            <div class="table-responsive">
                <table class="salary-results-table">
                    <thead>
                        <tr>
                            <th rowspan="2">Сотрудник</th>
                            <th rowspan="2">Должность</th>
                            <th rowspan="2">Оклад</th>
                            <th rowspan="2">Премия</th>
                            <th rowspan="2">Отработано дней</th>
                            <th rowspan="2">Оклад факт</th>
                            <th rowspan="2">Премия факт</th>
                            <th rowspan="2">KPI</th>
                            <th rowspan="2">Штрафы</th>
                            <th rowspan="2">Итого</th>
                            <th colspan="2">Отклонение по ФОТ</th>
                        </tr>
                        <tr>
                            <th>Сумма</th>
                            <th>%</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${results.map(result => {
                            const fotDeviationSum = result.fot_deviation_sum || 0;
                            const fotDeviationPercent = result.fot_deviation_percent || 0;
                            return `
                            <tr>
                                <td><strong>${escapeHtml(result.name || '')}</strong></td>
                                <td>${escapeHtml(result.position || '')}</td>
                                <td>${(result.variables?.fixed_salary || 0).toLocaleString('ru-RU')}</td>
                                <td>
                                    ${(result.variables?.bonus || 0).toLocaleString('ru-RU')}
                                    ${result.variables?.bonus_comment ? `<br><small class="comment">${escapeHtml(result.variables.bonus_comment)}</small>` : ''}
                                </td>
                                <td>${result.worked_days || 0}</td>
                                <td><strong>${(result.salary_fact || 0).toLocaleString('ru-RU')}</strong></td>
                                <td>
                                    <strong>${(result.bonus_fact || 0).toLocaleString('ru-RU')}</strong>
                                    ${result.variables?.bonus_comment ? `<br><small class="comment">${escapeHtml(result.variables.bonus_comment)}</small>` : ''}
                                </td>
                                <td>
                                    ${(result.variables?.kpi || 0).toLocaleString('ru-RU')}
                                    ${result.variables?.kpi_comment ? `<br><small class="comment">${escapeHtml(result.variables.kpi_comment)}</small>` : ''}
                                </td>
                                <td>
                                    ${(result.variables?.penalty || 0).toLocaleString('ru-RU')}
                                    ${result.variables?.penalty_comment ? `<br><small class="comment">${escapeHtml(result.variables.penalty_comment)}</small>` : ''}
                                </td>
                                <td class="total-cell"><strong>${(result.total_salary || 0).toLocaleString('ru-RU')}</strong></td>
                                <td class="${fotDeviationSum < 0 ? 'negative' : 'positive'}">
                                    ${fotDeviationSum.toLocaleString('ru-RU')}
                                </td>
                                <td class="${fotDeviationSum < 0 ? 'negative' : 'positive'}">
                                    ${fotDeviationPercent.toFixed(2)}%
                                </td>
                            </tr>
                            `;
                        }).join('')}
                        <tr class="department-total">
                            <td colspan="5"><strong>Итого по отделу:</strong></td>
                            <td><strong>${totals.salary_fact.toLocaleString('ru-RU')}</strong></td>
                            <td><strong>${totals.bonus_fact.toLocaleString('ru-RU')}</strong></td>
                            <td><strong>${totals.kpi.toLocaleString('ru-RU')}</strong></td>
                            <td><strong>${totals.penalty.toLocaleString('ru-RU')}</strong></td>
                            <td class="total-cell"><strong>${totals.total.toLocaleString('ru-RU')}</strong></td>
                            <td colspan="2">${totals.fot_deviation.toFixed(2)}%</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        `;
    }
    
    window.calculateVacation = function() {
        const salary = parseFloat(prompt('Введите оклад (без премии и KPI):', '0'));
        const workingDays = parseInt(prompt('Введите количество рабочих дней в месяце:', '21'));
        const vacationDays = parseInt(prompt('Введите количество дней отпуска:', '14'));
        if (!salary || !workingDays || !vacationDays) {
            alert('Введите корректные данные');
            return;
        }
        const dailyRate = salary / workingDays;
        const vacationDaily = dailyRate * 0.7;
        const totalVacation = vacationDaily * vacationDays;
        const result = `
            Расчет отпускных:
            -----------------
            Оклад: ${salary.toLocaleString('ru-RU')} руб.
            Рабочих дней: ${workingDays}
            Дневная ставка: ${dailyRate.toFixed(2)} руб.
            Отпускная ставка (-30%): ${vacationDaily.toFixed(2)} руб.
            Дней отпуска: ${vacationDays}
            
            ИТОГО: ${totalVacation.toLocaleString('ru-RU')} руб.
        `;
        alert(result);
    };
    
    window.exportSalaryToExcel = function() {
        alert('Функция экспорта в Excel будет реализована в следующем обновлении');
    };
    
    window.generateSalaryReport = function() {
        alert('Функция формирования отчета будет реализована в следующем обновлении');
    };
    
    function loadSalaryFormulas() {
        fetch('api/handler.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'getSalaryFormulas' })
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                renderSalaryFormulas(data.formulas || {});
            }
        })
        .catch(error => {
            document.getElementById('formulasList').innerHTML = 
                '<div class="error">Ошибка загрузки формул</div>';
        });
    }
    
    function renderSalaryFormulas(formulas) {
        let html = '';
        if (Object.keys(formulas).length === 0) {
            html = '<p>Нет сохраненных формул</p>';
        } else {
            for (const [id, formula] of Object.entries(formulas)) {
                html += `
                    <div class="formula-item">
                        <h5>${escapeHtml(formula.name || '')}</h5>
                        <div class="formula-expr">${escapeHtml(formula.formula || '')}</div>
                        <p><small>${escapeHtml(formula.description || '')}</small></p>
                        <button onclick="useFormula('${id}')" class="btn btn-primary" style="padding: 5px 10px; font-size: 12px;">Использовать</button>
                        <button onclick="deleteFormula('${id}')" class="btn btn-cancel" style="padding: 5px 10px; font-size: 12px;">Удалить</button>
                    </div>
                `;
            }
        }
        document.getElementById('formulasList').innerHTML = html;
    }
    
    window.saveFormula = function() {
        const name = document.getElementById('formulaName').value.trim();
        const expression = document.getElementById('formulaExpression').value.trim();
        const description = document.getElementById('formulaDescription').value.trim();
        if (!name || !expression) {
            alert('Заполните название и формулу');
            return;
        }
        fetch('api/handler.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'saveSalaryFormula',
                formula: {
                    name: name,
                    formula: expression,
                    description: description
                }
            })
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                alert('Формула сохранена!');
                document.getElementById('formulaName').value = '';
                document.getElementById('formulaExpression').value = '';
                document.getElementById('formulaDescription').value = '';
                loadSalaryFormulas();
            } else {
                alert('Ошибка сохранения формулы: ' + (data.error || ''));
            }
        })
        .catch(error => {
            alert('Ошибка: ' + error.message);
        });
    };
    
    window.useFormula = function(formulaId) {
        alert('Формула выбрана. Теперь при расчете будет использоваться эта формула.');
    };
    
    window.deleteFormula = function(formulaId) {
        if (confirm('Удалить эту формулу?')) {
            alert('Функция удаления формул будет реализована позже');
        }
    };
    
    function testApi() {
        const url = apiUrlInput.value.trim();
        if (!url) {
            postmanResult.textContent = 'Введите URL';
            postmanResult.className = 'postman-result status-error';
            postmanResult.style.display = 'block';
            return;
        }
        postmanResult.textContent = 'Отправка запроса...';
        postmanResult.className = 'postman-result';
        postmanResult.style.display = 'block';
        fetch(url, {
            method: 'GET',
            headers: { 'Accept': 'application/json' }
        })
        .then(response => {
            postmanResult.innerHTML = `
                <strong>Статус:</strong> ${response.status} ${response.statusText}<br>
                <strong>URL:</strong> ${url}
            `;
            postmanResult.className = response.status === 200 ? 
                'postman-result status-success' : 'postman-result status-error';
            return response.text();
        })
        .then(data => {
            try {
                const jsonData = JSON.parse(data);
                postmanResult.innerHTML += `<br><strong>Ответ:</strong><pre>${JSON.stringify(jsonData, null, 2)}</pre>`;
            } catch {
                postmanResult.innerHTML += `<br><strong>Ответ:</strong><pre>${data}</pre>`;
            }
        })
        .catch(error => {
            postmanResult.innerHTML = `
                <strong>Ошибка:</strong> ${error.message}<br>
                <strong>URL:</strong> ${url}
            `;
            postmanResult.className = 'postman-result status-error';
        });
    }
    
    if (apiUrlInput) {
        apiUrlInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                testApi();
            }
        });
    }
});