document.addEventListener('DOMContentLoaded', async () => {
    // Check session & Load Data
    try {
        const response = await fetch('/api/tuition');
        
        // Handle unauthenticated state
        if (response.status === 401) {
            window.location.href = '/index.html';
            return;
        }

        const data = await response.json();
        
        if (data.success) {
            populateDashboard(data.data, data.user);
        } else {
            console.error('Failed to load tuition details:', data.message);
        }
    } catch (error) {
        console.error('Network Error Dashboard:', error);
    }

    // Secure Logout hook globally
    const logoutBtnDesktop = document.getElementById('logoutBtnDesktop');
    if (logoutBtnDesktop) {
        logoutBtnDesktop.addEventListener('click', async () => {
            try {
                await fetch('/api/logout', { method: 'POST' });
                window.location.href = '/index.html';
            } catch (err) {
                console.error("Logout failed:", err);
            }
        });
    }
});

function populateDashboard(tuitionData, user) {
    const tableBody = document.getElementById('tuitionTableBody');
    const statTotalBalance = document.getElementById('statTotalBalance');
    const statDiscounts = document.getElementById('statDiscounts');
    
    const profileName = document.getElementById('profileName');
    const profileRole = document.getElementById('profileRole');
    const profileId = document.getElementById('profileId');
    const profileEmail = document.getElementById('profileEmail');

    // Update User Info
    if (profileName) profileName.textContent = user.name || 'Unknown Student';
    if (profileRole) profileRole.textContent = (user.role || 'Student').charAt(0).toUpperCase() + (user.role || 'student').slice(1);
    if (profileId) profileId.textContent = user.studentId || '--';
    if (profileEmail) profileEmail.textContent = user.email || '--';

    // Clear loading state
    if (tableBody) tableBody.innerHTML = '';

    if (!tuitionData || tuitionData.length === 0) {
        if (tableBody) tableBody.innerHTML = '<tr><td colspan="6" class="text-center">No tuition records found.</td></tr>';
        return;
    }

    let totalBalanceSum = 0;
    let totalDiscountSum = 0;
    let totalMiscSum = 0;
    let totalBaseSum = 0;

    tuitionData.forEach(record => {
        const tuitionFee = parseFloat(record.tuitionFee) || 0;
        const miscFee = parseFloat(record.miscFee) || 0;
        const discount = parseFloat(record.discount) || 0;
        const totalAmount = parseFloat(record.totalAmount) || 0;

        // Add to main stats
        totalBalanceSum += totalAmount;
        totalDiscountSum += discount;
        totalMiscSum += miscFee;
        totalBaseSum += tuitionFee;

        if (tableBody) {
            const tr = document.createElement('tr');
            
            // Format for Philippine Time
            const dateStr = new Date(record.generatedAt).toLocaleDateString('en-US', {
                timeZone: 'Asia/Manila', month: 'short', day: '2-digit', year: 'numeric'
            });

            const isPayment = record.totalAmount < 0;
            const displayAmount = isPayment ? `-₱${Math.abs(totalAmount).toFixed(2)}` : `₱${Math.abs(totalAmount).toFixed(2)}`;
            const amountColor = isPayment ? '#ef4444' : '#10b981';

            tr.innerHTML = `
                <td style="font-weight: 500;">${dateStr}</td>
                <td style="font-weight: 600; color: var(--primary);">${record.period || 'System Generation'}</td>
                <td>₱${Math.abs(tuitionFee).toFixed(2)}</td>
                <td>₱${Math.abs(miscFee).toFixed(2)}</td>
                <td class="text-gradient">₱${Math.abs(discount).toFixed(2)}</td>
                <td class="amount fw-bold" style="color: ${amountColor};">${displayAmount}</td>
                <td style="text-align: center;">
                    <button class="btn-small ripple" onclick="showReceiptModal('${encodeURIComponent(JSON.stringify(record))}', '${user.name}', '${user.studentId}')" title="View Secure Receipt">📄 View</button>
                </td>
            `;
            tableBody.appendChild(tr);
        }
    });

    // Update main stats UI (Ensure absolute balance for dashboard card)
    if (document.getElementById('statTotalBalance')) document.getElementById('statTotalBalance').textContent = `₱${Math.abs(totalBalanceSum).toFixed(2)}`;
    if (document.getElementById('statDiscounts')) document.getElementById('statDiscounts').textContent = `₱${Math.abs(totalDiscountSum).toFixed(2)}`;
}

// Receipt Modal Controller 
window.showReceiptModal = function(encodedRecord, userName, studentId) {
    const record = JSON.parse(decodeURIComponent(encodedRecord));
    
    document.getElementById('recName').textContent = userName;
    document.getElementById('recId').textContent = studentId || '--';
    document.getElementById('recAmount').textContent = `₱${Math.abs(parseFloat(record.totalAmount || record.amount)).toFixed(2)}`;
    document.getElementById('recRef').textContent = record.referenceNo || 'N/A';
    document.getElementById('recMethod').textContent = record.provider || 'System Invoice';

    // Itemized Breakdown
    document.getElementById('recBaseTuition').textContent = `₱${Math.abs(parseFloat(record.tuitionFee || 0)).toFixed(2)}`;
    document.getElementById('recMisc').textContent = `₱${Math.abs(parseFloat(record.miscFee || 0)).toFixed(2)}`;
    document.getElementById('recDiscount').textContent = `₱${Math.abs(parseFloat(record.discount || 0)).toFixed(2)}`;
    
    // Format to Philippine Time
    const optsDate = { timeZone: 'Asia/Manila', year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' };
    const dateObj = new Date(record.generatedAt || record.createdAt);
    
    document.getElementById('recDate').textContent = new Intl.DateTimeFormat('en-US', optsDate).format(dateObj);
    
    document.getElementById('receiptModal').classList.remove('hidden');
};

// Master PDF Export Logic
window.downloadPDF = function() {
    const element = document.getElementById('receiptContent');
    const ref = document.getElementById('recRef').textContent;
    const studentName = document.getElementById('recName').textContent;
    
    // Temporarily hide the action buttons for a clean PDF
    const actions = element.querySelector('.receipt-actions');
    actions.style.display = 'none';

    const opt = {
        margin: [10, 10],
        filename: `PAP_Receipt_${studentName}_${ref}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    // Use a light-themed container for the PDF for best print quality
    const originalTheme = document.documentElement.getAttribute('data-theme');
    document.documentElement.setAttribute('data-theme', 'light');

    html2pdf().set(opt).from(element).save().then(() => {
        // Restore UI state
        actions.style.display = 'flex';
        document.documentElement.setAttribute('data-theme', originalTheme);
    });
};
