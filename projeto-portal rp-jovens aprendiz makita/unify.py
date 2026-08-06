import re

# Read files
with open('index.html', 'r', encoding='utf-8') as f:
    login_html = f.read()
with open('gestor.html', 'r', encoding='utf-8') as f:
    gestor_html = f.read()
with open('aprendiz.html', 'r', encoding='utf-8') as f:
    aprendiz_html = f.read()
with open('minhas-rps.html', 'r', encoding='utf-8') as f:
    minhas_rps_html = f.read()

def extract_body(html_str):
    match = re.search(r'<body[^>]*>(.*)</body>', html_str, re.DOTALL | re.IGNORECASE)
    if match:
        content = match.group(1)
        content = re.sub(r'<script.*?</script>', '', content, flags=re.DOTALL | re.IGNORECASE)
        return content
    return ""

def extract_head(html_str):
    match = re.search(r'<head[^>]*>(.*?)</head>', html_str, re.DOTALL | re.IGNORECASE)
    if match:
        return match.group(1)
    return ""

base_head = extract_head(gestor_html)
login_head = extract_head(login_html)
if 'font-awesome' in login_head:
    fa_link = re.search(r'<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome[^>]+>', login_head).group(0)
    base_head = base_head.replace('</head>', f'    {fa_link}\n</head>')

style_match = re.search(r'<style>.*?body\s*\{.*?Segoe UI.*?</style>', login_head, re.DOTALL)
if style_match:
    base_head += "\n" + style_match.group(0)

def fix_links(content):
    content = content.replace('href="index.html"', 'href="#" onclick="showView(\'view-login\'); return false;"')
    content = content.replace('href="login.html"', 'href="#" onclick="showView(\'view-login\'); return false;"')
    content = content.replace('href="aprendiz.html"', 'href="#" onclick="showView(\'view-aprendiz\'); return false;"')
    content = content.replace('href="gestor.html"', 'href="#" onclick="showView(\'view-gestor\'); return false;"')
    content = content.replace('href="minhas-rps.html"', 'href="#" onclick="showView(\'view-minhas-rps\'); return false;"')
    # Also handle the button with onclick="window.location.href='aprendiz.html'"
    content = content.replace("window.location.href='aprendiz.html'", "showView('view-aprendiz')")
    content = content.replace("window.location.href='gestor.html'", "showView('view-gestor')")
    return content

view_login = fix_links(extract_body(login_html))
view_gestor = fix_links(extract_body(gestor_html))
view_aprendiz = fix_links(extract_body(aprendiz_html))
view_minhas_rps = fix_links(extract_body(minhas_rps_html))

js_script = r"""
    <script>
        function showView(viewId) {
            document.querySelectorAll('.view-section').forEach(el => el.classList.remove('active'));
            document.getElementById(viewId).classList.add('active');
            window.scrollTo(0, 0);
        }

        function handleLogin() {
            const emailInput = document.getElementById('login-email');
            const errorMsg = document.getElementById('login-error');
            const email = emailInput.value.trim().toLowerCase();
            
            if (!email) {
                errorMsg.textContent = "Introduza um endereço de e-mail, de telefone ou do Skype válido.";
                errorMsg.classList.remove('hidden');
                emailInput.style.borderBottomColor = '#e81123';
                return;
            }
            
            if (email.includes('admin') || email.includes('gestor') || email.includes('melgaco')) {
                showView('view-gestor');
            } else {
                showView('view-aprendiz');
            }
        }

        function openAdminModal() {
            const modal = document.getElementById('adminRpModal');
            if (modal) {
                modal.classList.remove('hidden');
                modal.classList.add('flex');
            }
        }

        function openNovaRpModal() {
            const modal = document.getElementById('novaRpModal');
            if(modal) {
                modal.classList.remove('hidden');
                modal.classList.add('flex');
            }
        }

        function fecharNovaRpModal() {
            const modal = document.getElementById('novaRpModal');
            if(modal) {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
            }
        }
        
        document.addEventListener('DOMContentLoaded', () => {
            const cnpjInput = document.getElementById('cnpjFornecedor');
            const nomeFornecedorInput = document.getElementById('nomeFornecedor');
            
            if(cnpjInput) {
                cnpjInput.addEventListener('input', function (e) {
                    let value = e.target.value.replace(/\D/g, '');
                    if (value.length > 14) value = value.slice(0, 14);
                    
                    value = value.replace(/^(\d{2})(\d)/, '$1.$2');
                    value = value.replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3');
                    value = value.replace(/\.(\d{3})(\d)/, '.$1/$2');
                    value = value.replace(/(\d{4})(\d)/, '$1-$2');
                    e.target.value = value;
                    
                    if (value === "") {
                        nomeFornecedorInput.value = "";
                        return;
                    }
                    
                    const cleanCnpj = value.replace(/\D/g, '');
                    if (cleanCnpj.length === 14) {
                        fetch(`https://brasilapi.com.br/api/cnpj/v1/${cleanCnpj}`)
                            .then(response => response.json())
                            .then(data => {
                                if (data.razao_social) {
                                    nomeFornecedorInput.value = data.nome_fantasia || data.razao_social;
                                } else {
                                    nomeFornecedorInput.value = "CNPJ não encontrado";
                                }
                            })
                            .catch(error => {
                                nomeFornecedorInput.value = "Erro ao buscar CNPJ";
                            });
                    }
                });
            }
        });
    </script>
"""

unified_html = """<!DOCTYPE html>
<html lang="pt-BR">
<head>
""" + base_head + """
    <style>
        .view-section { display: none; }
        .view-section.active { display: block; }
        /* For login screen background */
        #view-login {
            background-image: url('https://aadcdn.msauth.net/shared/1.0/content/images/backgrounds/2_bc3d32a696895f78c19df6c717586a5d.svg');
            background-size: cover;
            background-position: center;
        }
    </style>
</head>
<body class="antialiased bg-background">

    <!-- ================= TELA DE LOGIN MICROSOFT ================= -->
    <div id="view-login" class="view-section active fixed inset-0 z-[200]">
""" + view_login + """
    </div>

    <!-- ================= DASHBOARD DO GESTOR ================= -->
    <div id="view-gestor" class="view-section min-h-screen">
""" + view_gestor + """
    </div>

    <!-- ================= PAINEL DE ACESSO DO APRENDIZ ================= -->
    <div id="view-aprendiz" class="view-section min-h-screen">
""" + view_aprendiz + """
    </div>

    <!-- ================= MINHAS RPs (APRENDIZ) ================= -->
    <div id="view-minhas-rps" class="view-section min-h-screen">
""" + view_minhas_rps + """
    </div>

    <!-- ================= SCRIPTS UNIFICADOS ================= -->
""" + js_script + """
</body>
</html>
"""

with open('index.html', 'w', encoding='utf-8') as f:
    f.write(unified_html)

print("All files merged into index.html")
