import re

with open('index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Atualizar imports no módulo Firebase
old_imports = 'import { getFirestore, collection, addDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";'
new_imports = 'import { getFirestore, collection, addDoc, query, where, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";'
content = content.replace(old_imports, new_imports)

# 2. Adicionar função buscarDadosUsuario ao módulo
firebase_module_insert_point = "window.salvarNovoAprendiz = async function() {"
buscar_dados_func = """
  window.buscarDadosUsuario = async function(email) {
      try {
          const q = query(collection(db, "aprendizes"), where("email", "==", email));
          const querySnapshot = await getDocs(q);
          if (!querySnapshot.empty) {
              const userDoc = querySnapshot.docs[0].data();
              return { 
                  nome: userDoc.nome || userDoc.nomeCompleto || "Aprendiz Makita",
                  funcao: userDoc.cargo || userDoc.funcao || "Jovem Aprendiz"
              };
          }
      } catch (error) {
          console.error("Erro ao buscar dados do Firestore:", error);
      }
      
      // Fallback para caso não exista na collection (mock exemplo Erik Santos)
      return {
          nome: "Erik Santos",
          funcao: "Jovem Aprendiz"
      };
  };

  """
content = content.replace(firebase_module_insert_point, buscar_dados_func + firebase_module_insert_point)

# 3. Atualizar updateAprendizUI
old_update_ui = r"function updateAprendizUI\(user\) \{.*?document\.querySelectorAll\('\.sidebar-user-email'\)\.forEach\(el => el\.textContent = email\);.*?\}"
new_update_ui = """function updateAprendizUI(user) {
            const name = user.nome || "Erik Santos";
            const role = user.funcao || "Jovem Aprendiz";
            const initial = name.charAt(0).toUpperCase();
            
            document.querySelectorAll('.sidebar-user-name').forEach(el => el.textContent = name);
            document.querySelectorAll('.sidebar-user-email').forEach(el => el.textContent = role);
            document.querySelectorAll('.sidebar-user-avatar').forEach(el => el.textContent = initial);
            document.querySelectorAll('.aprendiz-greeting').forEach(el => el.textContent = 'Olá, ' + name + ' 👋');

            // Troca dinamica das cores da borda
            const colors = ['#00363C', '#6CD6E4', '#497F85'];
            document.querySelectorAll('#view-aprendiz .ticket-card .status-strip').forEach(strip => {
                const randomColor = colors[Math.floor(Math.random() * colors.length)];
                strip.className = 'status-strip'; // limpa o bg-color anterior
                strip.style.backgroundColor = randomColor;
            });
        }"""
content = re.sub(r'function updateAprendizUI\(user\) \{.*?\}\n        \}', new_update_ui, content, flags=re.DOTALL)


# 4. Atualizar handleLogin
old_handle_login = r"function handleLogin\(\) \{.*?else \{\s*updateAprendizUI\(\{displayName: email\.split\('@'\)\[0\], email: email\}\);\s*showView\('view-aprendiz'\);\s*\}\s*\}"
new_handle_login = """async function handleLogin() {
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
                let userData = { nome: "Erik Santos", funcao: "Jovem Aprendiz" };
                if (window.buscarDadosUsuario) {
                    userData = await window.buscarDadosUsuario(email);
                }
                updateAprendizUI(userData);
                showView('view-aprendiz');
            }
        }"""
content = re.sub(r'function handleLogin\(\) \{.*?showView\(\'view-aprendiz\'\);\s*\}\s*\}', new_handle_login, content, flags=re.DOTALL)

with open('index.html', 'w', encoding='utf-8') as f:
    f.write(content)
