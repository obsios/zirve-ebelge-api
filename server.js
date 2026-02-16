const express = require('express');
const fetch = require('node-fetch');
const path = require('path');
const https = require('https');

const app = express();
const PORT = 3000;

// Create an HTTPS agent that ignores SSL errors (for dev only)
const httpsAgent = new https.Agent({ rejectUnauthorized: false });

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files
app.use(express.static(path.join(__dirname)));

// ============================================================
// 1) REGISTER PROXY
// POST /api/register
// ============================================================
app.post('/api/register', async (req, res) => {
    try {
        const { firstName, lastName, email, password } = req.body;

        // First, get the register page to obtain antiforgery cookie
        const pageRes = await fetch('https://idmregister.zirveyazilim.net/register', {
            method: 'GET',
            agent: httpsAgent,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36 Edg/144.0.0.0',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            }
        });

        // Extract cookies from the page response
        const pageCookies = pageRes.headers.raw()['set-cookie'];
        let cookieStr = '';
        if (pageCookies) {
            cookieStr = pageCookies.map(c => c.split(';')[0]).join('; ');
        }

        // Build form body exactly like the original request
        const formBody = new URLSearchParams();
        formBody.append('model[firstName]', firstName);
        formBody.append('model[lastName]', lastName);
        formBody.append('model[email]', email);
        formBody.append('model[password]', password);
        formBody.append('model[repeatPassword]', password);
        formBody.append('model[acceptTermsOfService]', 'true');
        formBody.append('model[acceptProcessingPersonalData]', 'true');
        formBody.append('model[acceptInformationSharing]', 'true');
        formBody.append('model[credentials][0][value]', password);
        formBody.append('model[credentials][0][temporary]', 'false');
        formBody.append('model[credentials][0][type]', 'password');

        const registerRes = await fetch('https://idmregister.zirveyazilim.net/Register', {
            method: 'POST',
            agent: httpsAgent,
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'X-Requested-With': 'XMLHttpRequest',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36 Edg/144.0.0.0',
                'Accept': '*/*',
                'Origin': 'https://idmregister.zirveyazilim.net',
                'Referer': 'https://idmregister.zirveyazilim.net/register',
                'Cookie': cookieStr,
            },
            body: formBody.toString()
        });

        // Try to parse JSON, fallback to text
        const contentType = registerRes.headers.get('content-type') || '';
        let data;
        if (contentType.includes('application/json')) {
            data = await registerRes.json();
        } else {
            const text = await registerRes.text();
            // Try to parse as JSON anyway (sometimes content-type is wrong)
            try {
                data = JSON.parse(text);
            } catch {
                data = { rawResponse: text, status: registerRes.status };
            }
        }

        res.json({
            success: true,
            statusCode: registerRes.status,
            data: data
        });
    } catch (error) {
        console.error('Register error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================================
// 2) LOGIN PROXY - Step 1: Get login page (session_code, execution, tab_id)
// POST /api/login
// ============================================================
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // Step 1: GET the login page to extract form action URL
        const loginPageRes = await fetch('https://onlinekullanici.zirveyazilim.net/auth/realms/Zirve/protocol/openid-connect/auth?client_id=zirve-desktop&redirect_uri=wss://keycloak/signin-callback&response_type=code&scope=openid+profile+email&code_challenge_method=plain&code_challenge=qMkKMrE_GXCugfASFWUGQvOmrLnVEjddC7F8Wt0wcOI&state=8c3cb0b70a8b4dbb8089032932311c6c', {
            method: 'GET',
            agent: httpsAgent,
            redirect: 'manual',
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36 Edg/144.0.0.0',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            }
        });

        // Follow redirects manually to get the final login page
        let finalUrl = loginPageRes.headers.get('location') || loginPageRes.url;
        let cookies = [];

        // Collect cookies
        const setCookies = loginPageRes.headers.raw()['set-cookie'];
        if (setCookies) {
            cookies = setCookies.map(c => c.split(';')[0]);
        }

        // If redirected, follow
        let loginPageHtml;
        if (loginPageRes.status === 302 || loginPageRes.status === 301) {
            // Resolve relative URL
            if (!finalUrl.startsWith('http')) {
                finalUrl = new URL(finalUrl, 'https://onlinekullanici.zirveyazilim.net').toString();
            }
            const followRes = await fetch(finalUrl, {
                method: 'GET',
                agent: httpsAgent,
                redirect: 'manual',
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36 Edg/144.0.0.0',
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Cookie': cookies.join('; '),
                }
            });
            const moreCookies = followRes.headers.raw()['set-cookie'];
            if (moreCookies) {
                cookies = cookies.concat(moreCookies.map(c => c.split(';')[0]));
            }
            loginPageHtml = await followRes.text();
            finalUrl = followRes.url || finalUrl;
        } else {
            loginPageHtml = await loginPageRes.text();
        }

        // Extract the form action URL from HTML
        const actionMatch = loginPageHtml.match(/action="([^"]+)"/);
        if (!actionMatch) {
            return res.json({
                success: false,
                error: 'Login sayfasından form action URL bulunamadı',
                html: loginPageHtml.substring(0, 500)
            });
        }

        let actionUrl = actionMatch[1].replace(/&amp;/g, '&');
        if (!actionUrl.startsWith('http')) {
            actionUrl = new URL(actionUrl, 'https://onlinekullanici.zirveyazilim.net').toString();
        }

        // Step 2: POST credentials to the action URL
        const formBody = new URLSearchParams();
        formBody.append('username', email);
        formBody.append('password', password);
        formBody.append('credentialId', '');

        const authRes = await fetch(actionUrl, {
            method: 'POST',
            agent: httpsAgent,
            redirect: 'manual',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36 Edg/144.0.0.0',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Origin': 'https://onlinekullanici.zirveyazilim.net',
                'Referer': finalUrl,
                'Cookie': cookies.join('; '),
            },
            body: formBody.toString()
        });

        const authCookies = authRes.headers.raw()['set-cookie'];
        if (authCookies) {
            cookies = cookies.concat(authCookies.map(c => c.split(';')[0]));
        }

        // If 302 => success, extract code from Location
        if (authRes.status === 302) {
            const location = authRes.headers.get('location');
            const codeMatch = location ? location.match(/code=([^&]+)/) : null;
            const sessionStateMatch = location ? location.match(/session_state=([^&]+)/) : null;

            if (codeMatch) {
                // Step 3: Exchange authorization code for tokens
                const tokenBody = new URLSearchParams();
                tokenBody.append('client_id', 'zirve-desktop');
                tokenBody.append('grant_type', 'authorization_code');
                tokenBody.append('code', codeMatch[1]);
                tokenBody.append('redirect_uri', 'wss://keycloak/signin-callback');
                tokenBody.append('code_verifier', 'qMkKMrE_GXCugfASFWUGQvOmrLnVEjddC7F8Wt0wcOI');

                const tokenRes = await fetch('https://onlinekullanici.zirveyazilim.net/auth/realms/Zirve/protocol/openid-connect/token', {
                    method: 'POST',
                    agent: httpsAgent,
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded',
                        'User-Agent': 'Zirve',
                        'Accept-Charset': 'utf-8',
                    },
                    body: tokenBody.toString()
                });

                const tokenData = await tokenRes.json();

                return res.json({
                    success: true,
                    message: 'Giriş başarılı!',
                    statusCode: authRes.status,
                    code: codeMatch[1],
                    sessionState: sessionStateMatch ? sessionStateMatch[1] : null,
                    tokens: tokenData
                });
            }

            return res.json({
                success: true,
                message: 'Giriş başarılı (302 redirect)',
                statusCode: authRes.status,
                location: location
            });
        }

        // If not 302, it means login failed; return the error page
        const responseHtml = await authRes.text();
        // Try to extract error message from HTML
        const errorMatch = responseHtml.match(/kc-feedback-text[^>]*>([^<]+)/);
        const errorMessage = errorMatch ? errorMatch[1].trim() : 'Bilinmeyen hata';

        res.json({
            success: false,
            message: errorMessage,
            statusCode: authRes.status,
        });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================================
// 3) TOKEN REFRESH PROXY
// POST /api/token-refresh
// ============================================================
app.post('/api/token-refresh', async (req, res) => {
    try {
        const { refreshToken } = req.body;

        const tokenBody = new URLSearchParams();
        tokenBody.append('client_id', 'zirve-desktop');
        tokenBody.append('grant_type', 'refresh_token');
        tokenBody.append('refresh_token', refreshToken);

        const tokenRes = await fetch('https://onlinekullanici.zirveyazilim.net/auth/realms/Zirve/protocol/openid-connect/token', {
            method: 'POST',
            agent: httpsAgent,
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'User-Agent': 'Zirve',
                'Accept-Charset': 'utf-8',
            },
            body: tokenBody.toString()
        });

        const data = await tokenRes.json();
        res.json({
            success: true,
            statusCode: tokenRes.status,
            data: data
        });
    } catch (error) {
        console.error('Token refresh error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================================
// 4) FATURA AUTHENTICATE PROXY
// POST /api/fatura-auth
// ============================================================
app.post('/api/fatura-auth', async (req, res) => {
    try {
        const { accessToken, username, password, taxNumber, sourceApplication, company } = req.body;

        const authRes = await fetch('https://ebelgeurl.zirveyazilim.net/api/v1/user-management/authenticate', {
            method: 'POST',
            agent: httpsAgent,
            headers: {
                'Content-Type': 'application/json',
                'Accept-Charset': 'utf-8',
                'Authorization': `Bearer ${accessToken}`,
                'User-Agent': 'Zirve',
            },
            body: JSON.stringify({
                username: username,
                password: password,
                taxNumber: taxNumber,
                sourceApplication: sourceApplication || 'Müşavir',
                company: parseInt(company) || 2
            })
        });

        const data = await authRes.json();
        res.json({
            success: true,
            statusCode: authRes.status,
            data: data
        });
    } catch (error) {
        console.error('Fatura auth error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================================
// 5) FATURA DOCUMENTS PROXY
// POST /api/fatura-documents
// ============================================================
app.post('/api/fatura-documents', async (req, res) => {
    try {
        const { accessToken, userId, taxPayerTaxNumber, taxPayerIdentityNumber, date, invoiceWay, documentType } = req.body;

        const params = new URLSearchParams();
        if (taxPayerTaxNumber) params.append('TaxPayerTaxNumber', taxPayerTaxNumber);
        if (taxPayerIdentityNumber) params.append('TaxPayerIdentityNumber', taxPayerIdentityNumber);
        if (date) params.append('Date', date);
        if (invoiceWay) params.append('InvoiceWay', invoiceWay);
        if (documentType) params.append('DocumentType', documentType);

        const url = `https://ebelgeurl.zirveyazilim.net/api/v1/user-management/users/${userId}/documents?${params.toString()}`;

        const docsRes = await fetch(url, {
            method: 'GET',
            agent: httpsAgent,
            headers: {
                'Content-Type': 'application/json',
                'Accept-Charset': 'utf-8',
                'Authorization': `Bearer ${accessToken}`,
                'User-Agent': 'Zirve',
            }
        });

        const data = await docsRes.json();
        res.json({
            success: true,
            statusCode: docsRes.status,
            data: data
        });
    } catch (error) {
        console.error('Fatura documents error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================================
// 6) FATURA XML PROXY
// POST /api/fatura-xml
// ============================================================
app.post('/api/fatura-xml', async (req, res) => {
    try {
        const { accessToken, userId, sellerTaxNumber, documentId } = req.body;

        // URL format from faturaiste.txt (line 24, 59):
        // /users/{userId}/sellers/{sellerTax}/documents/{docId}
        const url = `https://ebelgeurl.zirveyazilim.net/api/v1/user-management/users/${userId}/sellers/${sellerTaxNumber}/documents/${documentId}`;

        const xmlRes = await fetch(url, {
            method: 'GET',
            agent: httpsAgent,
            headers: {
                'Content-Type': 'application/json',
                'Accept-Charset': 'utf-8',
                'Authorization': `Bearer ${accessToken}`,
                'User-Agent': 'Zirve',
            }
        });

        // The response is likely the XML content directly or a JSON with XML?
        // Based on faturaiste.txt line 32: "ve yanıt olarak dümdüz xml gelir fatura için"
        // But for SMM (line 68), it looks like PDF/binary content?
        // Let's try to get text first.
        const contentType = xmlRes.headers.get('content-type') || '';

        let data;
        if (contentType.includes('application/json')) {
            data = await xmlRes.json();
        } else {
            data = await xmlRes.text();
        }

        res.json({
            success: true,
            statusCode: xmlRes.status,
            contentType: contentType,
            data: data
        });
    } catch (error) {
        console.error('Fatura XML error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================================
// 7) INCOMING DOCUMENTS PROXY (Date Range)
// POST /api/fatura-incoming
// ============================================================
app.post('/api/fatura-incoming', async (req, res) => {
    try {
        const { accessToken, userId, taxPayerTaxNumber, startDate, endDate, documentType } = req.body;

        const params = new URLSearchParams();
        if (taxPayerTaxNumber) params.append('TaxPayerTaxNumber', taxPayerTaxNumber);
        if (startDate) params.append('StartDate', startDate);
        if (endDate) params.append('EndDate', endDate);
        if (documentType) params.append('DocumentType', documentType);

        const url = `https://ebelgeurl.zirveyazilim.net/api/v1/user-management/users/${userId}/documents/incoming?${params.toString()}`;

        const docsRes = await fetch(url, {
            method: 'GET',
            agent: httpsAgent,
            headers: {
                'Content-Type': 'application/json',
                'Accept-Charset': 'utf-8',
                'Authorization': `Bearer ${accessToken}`,
                'User-Agent': 'Zirve',
            }
        });

        const data = await docsRes.json();
        res.json({
            success: true,
            statusCode: docsRes.status,
            data: data
        });
    } catch (error) {
        console.error('Fatura incoming error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});


// ============================================================
// 8) FATURA MONTHLY SUMMARY
// POST /api/fatura-monthly-summary
// ============================================================
app.post('/api/fatura-monthly-summary', async (req, res) => {
    try {
        const { accessToken, tenantId, filterInput } = req.body;
        // tenantId e.g. "GGNZ-9224"

        const params = new URLSearchParams();
        if (filterInput) {
            Object.keys(filterInput).forEach(key => {
                params.append(`FilterInput.${key}`, filterInput[key]);
            });
        }

        // URL from faturaiste.txt (line 199):
        // /api/v1/{tenantId}/taxpayers/invoices
        const url = `https://einvoiceservice-fs.zirveyazilim.net/api/v1/${tenantId}/taxpayers/invoices?${params.toString()}`;

        const summaryRes = await fetch(url, {
            method: 'GET',
            agent: httpsAgent,
            headers: {
                'Content-Type': 'application/json',
                'Accept-Charset': 'utf-8',
                'Authorization': `Bearer ${accessToken}`,
                'User-Agent': 'Zirve',
            }
        });

        const data = await summaryRes.json();
        res.json({
            success: true,
            statusCode: summaryRes.status,
            data: data
        });
    } catch (error) {
        console.error('Fatura monthly summary error:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Serve index.html for root
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
    console.log(`\n  Zirve E-Belge API calisiyor`);
    console.log(`  http://localhost:${PORT}\n`);
});
