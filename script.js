document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const form = document.getElementById('planner-form');
    const subjectsContainer = document.getElementById('subjects-container');
    const addSubjectBtn = document.getElementById('add-subject-btn');
    const resetBtn = document.getElementById('reset-plan');

    const emptyState = document.getElementById('empty-state');
    const dashboardOverview = document.getElementById('dashboard-overview');
    const scheduleContainer = document.getElementById('schedule-container');
    const scheduleTimeline = document.getElementById('schedule-timeline');

    const statSubjects = document.getElementById('stat-subjects');
    const statCompleted = document.getElementById('stat-completed');
    const statTotalTopics = document.getElementById('stat-total-topics');
    const statDaysLeft = document.getElementById('stat-days-left');
    const progressBar = document.getElementById('progress-bar');
    const progressPercentage = document.getElementById('progress-percentage');

    // State
    let state = {
        totalSessions: 0,
        completedSessions: 0
    };

    // Weight Map for algorithm
    const difficultyWeights = {
        'hard': 3,
        'medium': 2,
        'easy': 1
    };

    // Initialize Default State Check
    updateRemoveButtons();

    // Event Listeners
    addSubjectBtn.addEventListener('click', addSubjectRow);
    form.addEventListener('submit', generateSchedule);
    resetBtn.addEventListener('click', resetPlanner);

    // Dynamic Row Management
    function addSubjectRow() {
        const row = document.createElement('div');
        row.className = 'subject-row';
        row.innerHTML = `
            <div class="form-group">
                <input type="text" class="subj-name" placeholder="Subject Name" required>
            </div>
            <div class="form-group">
                <input type="date" class="subj-date" required>
            </div>
            <div class="form-group">
                <select class="subj-difficulty" required>
                    <option value="" disabled selected>Difficulty</option>
                    <option value="hard">Hard</option>
                    <option value="medium">Medium</option>
                    <option value="easy">Easy</option>
                </select>
            </div>
            <button type="button" class="btn-remove" title="Remove Subject">
                <i class="fa-solid fa-trash"></i>
            </button>
        `;

        row.querySelector('.btn-remove').addEventListener('click', () => {
            row.remove();
            updateRemoveButtons();
        });

        subjectsContainer.appendChild(row);
        updateRemoveButtons();

        // Ensure date picker constraint
        updateMinDates();
    }

    function updateRemoveButtons() {
        const rows = subjectsContainer.querySelectorAll('.subject-row');
        rows.forEach(row => {
            const btn = row.querySelector('.btn-remove');
            if (btn) { // Ensure button exists
                btn.style.display = rows.length > 1 ? 'flex' : 'none';
            }
        });
    }

    function updateMinDates() {
        const dateInputs = document.querySelectorAll('.subj-date');
        const today = new Date().toISOString().split('T')[0];
        dateInputs.forEach(input => {
            if (!input.min) input.min = today;
        });
    }
    updateMinDates(); // init on load

    // Core Logic: Schedule Generator
    function generateSchedule(e) {
        e.preventDefault();

        const dailyHours = parseFloat(document.getElementById('daily-hours').value);
        if (isNaN(dailyHours) || dailyHours <= 0) {
            alert("Please enter a valid number for daily study hours.");
            return;
        }

        const rows = document.querySelectorAll('.subject-row');
        let subjects = [];
        let minExamDateObj = null;
        let maxExamDateObj = null;

        const todayTimestamp = new Date();
        todayTimestamp.setHours(0, 0, 0, 0);

        // Parse inputs
        for (let row of rows) {
            const name = row.querySelector('.subj-name').value.trim();
            const dateStr = row.querySelector('.subj-date').value;
            const diff = row.querySelector('.subj-difficulty').value;

            const examDateObj = new Date(dateStr);
            examDateObj.setHours(0, 0, 0, 0);

            // Calculate days until exam
            const diffTime = examDateObj - todayTimestamp;
            const daysUntil = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            if (daysUntil <= 0) {
                alert(`Exam date for ${name || 'a subject'} must be in the future.`);
                return;
            }

            subjects.push({
                name,
                daysUntil,
                difficulty: diff,
                weight: difficultyWeights[diff],
                examDate: examDateObj
            });

            if (!minExamDateObj || examDateObj < minExamDateObj) minExamDateObj = examDateObj;
            if (!maxExamDateObj || examDateObj > maxExamDateObj) maxExamDateObj = examDateObj;
        }

        // Validate subjects exist
        if (subjects.length === 0) return;

        // Calculate maximum plan duration based on the furthest exam
        const planDurationDays = Math.ceil((maxExamDateObj - todayTimestamp) / (1000 * 60 * 60 * 24));
        const firstExamDays = Math.ceil((minExamDateObj - todayTimestamp) / (1000 * 60 * 60 * 24));

        processSchedule(subjects, dailyHours, planDurationDays, firstExamDays);
        showDashboard();
    }

    // Algorithm to distribute hours
    function processSchedule(subjects, dailyHours, totalDays, firstExamDays) {
        scheduleTimeline.innerHTML = '';
        state.totalSessions = 0;
        state.completedSessions = 0;

        // We will generate a schedule day by day
        // For simplicity in this version, we will generate the schedule up to the first exam day
        // or max 14 days if the exam is far away.
        const scheduleDaysCount = Math.min(firstExamDays, 14);

        for (let day = 1; day <= scheduleDaysCount; day++) {
            // Filter active subjects (exam has not passed by this day relative to today)
            // Since we bound scheduleDaysCount to firstExamDays, all subjects are active.

            // Calculate dynamic weights for this day based on proximity and difficulty
            // A simple implementation: distribute hours proportional to raw difficulty weight
            let totalWeight = subjects.reduce((sum, subj) => sum + subj.weight, 0);

            let dailySessions = [];
            let hoursAssigned = 0;

            subjects.forEach((subj, idx) => {
                // Base formula: (subject weight / total weight) * daily hours
                let allocatedHours = (subj.weight / totalWeight) * dailyHours;

                // Round to nearest 0.5 hours
                allocatedHours = Math.round(allocatedHours * 2) / 2;

                // Ensure at least 0.5 hr if weight exists, but don't exceed daily bounds easily
                if (allocatedHours < 0.5 && subj.weight > 0) allocatedHours = 0.5;

                if (allocatedHours > 0) {
                    dailySessions.push({
                        ...subj,
                        hours: allocatedHours
                    });
                    hoursAssigned += allocatedHours;
                }
            });

            // Normalize if rounding caused us to exceed or fall short significantly
            // (A greedy adjustment for perfectly matching dailyHours can be added, but this suffices for the MVP)

            renderDayCard(day, dailySessions);
            state.totalSessions += dailySessions.length;
        }

        // Update Dashboard Stats
        statSubjects.textContent = subjects.length;
        statTotalTopics.textContent = state.totalSessions;
        statCompleted.textContent = "0";
        statDaysLeft.textContent = scheduleDaysCount;
        updateProgress();
    }

    function renderDayCard(dayNum, sessions) {
        // Calculate date for the header
        const date = new Date();
        date.setDate(date.getDate() + dayNum - 1); // today is day 1
        const dateStr = date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

        const card = document.createElement('div');
        card.className = 'day-card';

        let sessionsHtml = sessions.map(session => `
            <div class="session-item ${session.difficulty}">
                <input type="checkbox" class="session-cb">
                <div class="session-info">
                    <span class="session-subj">${session.name}</span>
                    <span class="session-time"><i class="fa-regular fa-clock"></i> ${session.hours} hr</span>
                </div>
            </div>
        `).join('');

        card.innerHTML = `
            <div class="day-header">
                <h3>Day ${dayNum}</h3>
                <span class="day-date">${dateStr}</span>
            </div>
            <div class="study-sessions">
                ${sessionsHtml}
            </div>
        `;

        // Add checkbox logic
        const checkboxes = card.querySelectorAll('.session-cb');
        checkboxes.forEach(cb => {
            cb.addEventListener('change', (e) => {
                const item = e.target.closest('.session-item');
                if (e.target.checked) {
                    item.classList.add('completed');
                    state.completedSessions++;
                } else {
                    item.classList.remove('completed');
                    state.completedSessions--;
                }
                updateProgress();
            });
        });

        scheduleTimeline.appendChild(card);
    }

    function updateProgress() {
        statCompleted.textContent = state.completedSessions;

        if (state.totalSessions === 0) return;

        const percentage = Math.round((state.completedSessions / state.totalSessions) * 100);
        progressPercentage.textContent = `${percentage}%`;
        progressBar.style.width = `${percentage}%`;
    }

    // View Management
    function showDashboard() {
        emptyState.style.display = 'none';
        dashboardOverview.style.display = 'block';
        scheduleContainer.style.display = 'block';
        dashboardOverview.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function resetPlanner() {
        emptyState.style.display = 'flex';
        dashboardOverview.style.display = 'none';
        scheduleContainer.style.display = 'none';

        // Reset form completely
        form.reset();
        subjectsContainer.innerHTML = '';
        addSubjectRow(); // Add default row

        // Reset state
        state.totalSessions = 0;
        state.completedSessions = 0;
        updateProgress();

        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
});
