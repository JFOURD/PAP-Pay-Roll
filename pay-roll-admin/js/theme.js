(function() {
    const savedTheme = localStorage.getItem('pap-theme') || 'system';
    
    function applyTheme(theme) {
        const root = document.documentElement;
        if (theme === 'system') {
            const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            root.setAttribute('data-theme', isDark ? 'dark' : 'light');
        } else {
            root.setAttribute('data-theme', theme);
        }
    }

    // Immediate application to prevent flash
    applyTheme(savedTheme);

    window.addEventListener('DOMContentLoaded', () => {
        const themeSelect = document.getElementById('themeSelect');
        if (themeSelect) {
            themeSelect.value = savedTheme;
            themeSelect.addEventListener('change', (e) => {
                const newTheme = e.target.value;
                localStorage.setItem('pap-theme', newTheme);
                applyTheme(newTheme);
            });
        }
        
        // Watch for system changes if in system mode
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
            if (localStorage.getItem('pap-theme') === 'system') {
                applyTheme('system');
            }
        });
    });
})();
