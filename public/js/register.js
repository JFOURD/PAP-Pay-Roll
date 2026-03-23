document.addEventListener('DOMContentLoaded', () => {
    const registerForm = document.getElementById('registerForm');
    const registerError = document.getElementById('registerError');

    // Toggle Password Visibility
    const togglePassword = document.getElementById('togglePassword');
    const passwordInput = document.getElementById('password');
    const eyeIcon = document.getElementById('eyeIcon');
    
    if (togglePassword && passwordInput) {
        togglePassword.addEventListener('click', function () {
            const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
            passwordInput.setAttribute('type', type);
            if (type === 'text') {
                eyeIcon.textContent = '🙈';
            } else {
                eyeIcon.textContent = '👁️';
            }
        });
    }

    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const name = registerForm.name.value;
            const studentId = registerForm.studentId.value;
            const email = registerForm.email.value;
            const password = registerForm.password.value;
            
            if (!email.toLowerCase().includes('@gmail.com')) {
                showError('Please use a valid @gmail.com address.');
                return;
            }

            const submitBtn = registerForm.querySelector('button[type="submit"]');
            const originalText = submitBtn.textContent;
            submitBtn.textContent = 'Registering...';
            submitBtn.disabled = true;

            try {
                const response = await fetch('/api/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name, studentId, email, password })
                });

                const data = await response.json();

                if (data.success) {
                    window.location.href = data.redirect; // Redirect to login
                } else {
                    showError(data.message || 'Registration failed.');
                }
            } catch (error) {
                console.error('Registration Error:', error);
                showError('Network error. Is the server running?');
            } finally {
                submitBtn.textContent = originalText;
                submitBtn.disabled = false;
            }
        });
    }

    function showError(msg) {
        registerError.textContent = msg;
        registerError.classList.remove('hidden');
        setTimeout(() => {
            registerError.classList.add('hidden');
        }, 3000);
    }
});
