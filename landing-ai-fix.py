#!/usr/bin/env python3
"""Landing page AI-readiness fixes (landing pages only).

Updates the six main landing pages (English + zh, hi, es, ar, fr) and adds
FAQPage JSON-LD to the alternative pages from their existing visible FAQ text.
Run from the repository root.
"""
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent
BASE = "https://go-prepd.vercel.app"

LANG = {
    "en": {
        "file": "landing/index.html",
        "canonical": BASE + "/landing/",
        "title": "Prepd: Free Meal Planner, Pantry Tracker and Grocery List",
        "desc": "Prepd is a free meal planner, pantry tracker and grocery list app. Plan your week, cook with timers, use it offline. Free: every feature, no paywall, no paid tier.",
        "h1": [
            "Prepd, the free",
            "meal planner that",
            "starts from",
            '<span class="hl">your pantry.</span>',
        ],
        "lede": "Prepd is a meal-planning app that keeps your week, your pantry and your grocery list in one place. Plan your week, cook with timers, and let your pantry keep count. Prepd is free: every feature, no paywall, no paid tier.",
        "foot_free": "<strong>Prepd is free to use forever.</strong> Every feature is open to every account. There is no paywall, no paid tier, and no plan to add one.",
        "features": [
            "Meal plan for breakfast, lunch and dinner",
            "Pantry count that goes down when a meal is eaten",
            "Grocery list skips what you own and rounds to whole packs",
        ],
        "faq": [
            ("What is Prepd?",
             "Prepd is a free meal-planning web app. Plan breakfast, lunch and dinner for your week, let your pantry keep count, and cook with timers. Prepd builds your grocery list from your week plan and your pantry, works offline and speaks 6 languages."),
            ("How does the Prepd week plan work?",
             "Prepd gives breakfast, lunch and dinner a place on each day of the week. Add meals to one day or plan all seven, then move meals around when your week changes."),
            ("How does the pantry count work?",
             "Your pantry keeps count of what you have at home. When you plan a meal, Prepd checks your pantry for the ingredients it needs. When you mark a meal as eaten, the pantry count goes down for the ingredients you used."),
            ("How does the grocery list work?",
             "Prepd builds your grocery list from your week plan and your pantry. It skips what you already own and rounds each remaining item to whole packs. You see what you have and what you need to buy before you shop."),
            ("Does Prepd have cook timers?",
             "Yes. Prepd has timers built in for cooking. Start a timer while you cook and keep your attention on the food, not the clock. Timers work offline too."),
            ("Does Prepd work offline?",
             "Yes. Prepd works offline. You can plan your week, check your pantry and cook with timers without a connection. Your plan, pantry and grocery list are saved on your device."),
            ("Which languages does Prepd speak?",
             "Prepd speaks 6 languages: English, Chinese (Simplified), Hindi, Spanish, Arabic and French."),
            ("Do I need an account or an email address?",
             "No. You can open Prepd and start planning without an account. If you make an account, it is a username and a password. No email is collected."),
            ("What is the difference between Full kitchen and Simple planner?",
             "Full kitchen keeps count of your pantry and builds your grocery list from your week plan. Simple planner gives you a week plan and your own shopping lists without the pantry counting. You can switch modes in Settings at any time."),
            ("What does Prepd cost?",
             "Prepd is free: every feature, no paywall, no paid tier. Every feature is open to every account, and there is no plan to add a paid tier. You can open Prepd without an account."),
            ("Can I keep a copy of my plan?",
             "Yes. You can download a copy of your meal plan, recipes and pantry as text, CSV or a calendar file. Sign in to back up your plan, pantry and grocery list to your account, and import a Prepd export back whenever you like."),
        ],
    },
    "zh": {
        "file": "zh/landing/index.html",
        "canonical": BASE + "/zh/landing/",
        "title": "Prepd：免费的膳食计划、库存追踪与购物清单应用",
        "desc": "Prepd 是免费的膳食计划、库存追踪与购物清单应用。规划一周的早餐、午餐和晚餐，用计时器烹饪，可离线使用。免费：所有功能开放，没有付费墙，也没有付费档位。",
        "h1": [
            "Prepd，从你的库存",
            "开始的免费",
            '<span class="hl">膳食计划应用</span>',
        ],
        "lede": "Prepd 是一款把一周计划、库存和购物清单集中在一起的膳食计划应用。规划你的一周，用计时器烹饪，让库存持续计数。Prepd 免费：所有功能，没有付费墙，也没有付费档位。",
        "foot_free": "<strong>Prepd 永久免费使用。</strong> 每个功能对所有账户开放。没有付费墙，没有付费档位，也没有添加付费档位的计划。",
        "features": [
            "规划早餐、午餐和晚餐",
            "用餐后库存自动扣减",
            "购物清单跳过已有食材并向上取整为整包",
        ],
        "faq": [
            ("Prepd 是什么？",
             "Prepd 是一款免费的膳食计划网页应用。规划一周的早餐、午餐和晚餐，让库存持续计数，并用计时器烹饪。Prepd 根据你的周计划和库存生成购物清单，可离线使用，支持 6 种语言。"),
            ("Prepd 的一周计划怎么用？",
             "Prepd 为一周中的每一天都安排了早餐、午餐和晚餐。你可以只规划一天，也可以规划整周，然后在一周安排有变时调整餐食。"),
            ("库存计数是怎么工作的？",
             "库存会记录你家里现有的食材。规划餐食时，Prepd 会检查库存中所需的食材。当你把一餐标记为已吃，库存计数会扣除用掉的食材。"),
            ("购物清单是怎么生成的？",
             "Prepd 根据你的周计划和库存生成购物清单。它会跳过你已经有的食材，并把其余每样食材向上取整为整包。购物前你就能看清自己有什么、还需要买什么。"),
            ("Prepd 有烹饪计时器吗？",
             "有。Prepd 内置烹饪计时器。烹饪时启动计时器，把注意力放在食物上，不用盯着时间。计时器也可离线使用。"),
            ("Prepd 可以离线使用吗？",
             "可以。Prepd 可离线使用。没有网络也能规划一周、查看库存和用计时器烹饪。你的计划、库存和购物清单保存在设备上。"),
            ("Prepd 支持哪些语言？",
             "Prepd 支持 6 种语言：英语、简体中文、印地语、西班牙语、阿拉伯语和法语。"),
            ("使用 Prepd 需要账户或邮箱吗？",
             "不需要。你可以打开 Prepd 无需账户直接开始规划。如果创建账户，只需用户名和密码。不收集邮箱。"),
            ("完整厨房和简易规划有什么区别？",
             "完整厨房会根据你的周计划进行库存计数并生成购物清单。简易规划提供周计划和自建购物清单，不做库存计数。你可以随时在设置中切换模式。"),
            ("Prepd 多少钱？",
             "Prepd 免费：所有功能，没有付费墙，也没有付费档位。每个功能对所有账户开放，也没有添加付费档位的计划。你可以无需账户打开 Prepd。"),
            ("我可以保存一份计划副本吗？",
             "可以。你可以把膳食计划、食谱和库存下载为文本、CSV 或日历文件。登录后可以把计划、库存和购物清单备份到账户，也可以随时重新导入 Prepd 导出的文件。"),
        ],
    },
    "hi": {
        "file": "hi/landing/index.html",
        "canonical": BASE + "/hi/landing/",
        "title": "Prepd: मुफ़्त मील प्लानर, पैंट्री ट्रैकर और ग्रोसरी लिस्ट ऐप",
        "desc": "Prepd एक मुफ़्त मील प्लानर, पैंट्री ट्रैकर और ग्रोसरी लिस्ट ऐप है। हफ़्ता प्लान करें, टाइमर से पकाएँ, ऑफ़लाइन चलाएँ। मुफ़्त: हर सुविधा, कोई पेवॉल नहीं, कोई पेड टियर नहीं।",
        "h1": [
            "Prepd, वह मुफ़्त",
            "मील प्लानर जो",
            "आपकी पैंट्री से",
            '<span class="hl">शुरू होता है।</span>',
        ],
        "lede": "Prepd एक मील प्लानिंग ऐप है जो आपका हफ़्ता, आपकी पैंट्री और आपकी ग्रोसरी लिस्ट एक जगह रखता है। अपना हफ़्ता प्लान करें, टाइमर के साथ पकाएँ, और अपनी पैंट्री को गिनती रखने दें। Prepd मुफ़्त है: हर सुविधा, कोई पेवॉल नहीं, कोई पेड टियर नहीं।",
        "foot_free": "<strong>Prepd हमेशा के लिए मुफ़्त है।</strong> हर सुविधा हर खाते के लिए खुली है। कोई पेवॉल नहीं, कोई पेड टियर नहीं, और उसे जोड़ने का कोई प्लान नहीं है।",
        "features": [
            "नाश्ते, दोपहर के भोजन और रात के भोजन की योजना",
            "भोजन खाने पर घटती पैंट्री गिनती",
            "ग्रोसरी लिस्ट मौजूद चीज़ें छोड़ती है और पूरे पैक में गोल करती है",
        ],
        "faq": [
            ("Prepd क्या है?",
             "Prepd एक मुफ़्त मील प्लानिंग वेब ऐप है। अपने हफ़्ते के लिए नाश्ता, दोपहर का खाना और रात का खाना प्लान करें, अपनी पैंट्री को गिनती रखने दें, और टाइमर के साथ पकाएँ। Prepd आपके हफ़्ते के प्लान और पैंट्री से ग्रोसरी लिस्ट बनाता है, ऑफ़लाइन काम करता है और 6 भाषाएँ बोलता है।"),
            ("Prepd का हफ़्ते का प्लान कैसे काम करता है?",
             "Prepd हफ़्ते के हर दिन में नाश्ते, दोपहर के खाने और रात के खाने की जगह देता है। एक दिन प्लान करें या पूरे सात दिन, और हफ़्ता बदलने पर भोजन इधर-उधर करें।"),
            ("पैंट्री गिनती कैसे काम करती है?",
             "आपकी पैंट्री घर में मौजूद चीज़ों की गिनती रखती है। जब आप कोई भोजन प्लान करते हैं, तो Prepd पैंट्री में उसकी सामग्री देखता है। जब आप किसी भोजन को खाया हुआ चिह्नित करते हैं, तो पैंट्री गिनती इस्तेमाल हुई सामग्री से घट जाती है।"),
            ("ग्रोसरी लिस्ट कैसे बनती है?",
             "Prepd आपके हफ़्ते के प्लान और पैंट्री से ग्रोसरी लिस्ट बनाता है। यह उन चीज़ों को छोड़ देता है जो आपके पास पहले से हैं, और बाकी हर चीज़ को पूरे पैक में गोल करता है। खरीदारी से पहले आप देख सकते हैं कि आपके पास क्या है और क्या खरीदना है।"),
            ("क्या Prepd में पकाने के टाइमर हैं?",
             "हाँ। Prepd में पकाने के लिए टाइमर बने हुए हैं। पकाते समय टाइमर शुरू करें और ध्यान खाने पर रखें, घड़ी पर नहीं। टाइमर ऑफ़लाइन भी काम करते हैं।"),
            ("क्या Prepd ऑफ़लाइन काम करता है?",
             "हाँ। Prepd ऑफ़लाइन काम करता है। बिना कनेक्शन के अपना हफ़्ता प्लान करें, पैंट्री देखें और टाइमर के साथ पकाएँ। आपका प्लान, पैंट्री और ग्रोसरी लिस्ट आपके डिवाइस पर सहेजे जाते हैं।"),
            ("Prepd कौन सी भाषाएँ बोलता है?",
             "Prepd 6 भाषाएँ बोलता है: अंग्रेज़ी, चीनी (सरलीकृत), हिंदी, स्पेनिश, अरबी और फ़्रेंच।"),
            ("क्या मुझे खाता या ईमेल चाहिए?",
             "नहीं। आप Prepd खोलकर बिना खाते के प्लान करना शुरू कर सकते हैं। अगर आप खाता बनाते हैं, तो वह उपयोगकर्ता नाम और पासवर्ड है। कोई ईमेल नहीं लिया जाता।"),
            ("पूरा किचन और साधारण प्लानर में क्या फ़र्क़ है?",
             "पूरा किचन आपके हफ़्ते के प्लान से पैंट्री की गिनती रखता है और ग्रोसरी लिस्ट बनाता है। साधारण प्लानर बिना पैंट्री गिनती के हफ़्ते का प्लान और आपकी अपनी खरीद सूचियाँ देता है। आप कभी भी सेटिंग्स में मोड बदल सकते हैं।"),
            ("Prepd की कीमत कितनी है?",
             "Prepd मुफ़्त है: हर सुविधा, कोई पेवॉल नहीं, कोई पेड टियर नहीं। हर सुविधा हर खाते के लिए खुली है, और पेड टियर जोड़ने का कोई प्लान नहीं है। आप Prepd बिना खाते के खोल सकते हैं।"),
            ("क्या मैं अपने प्लान की प्रति रख सकता हूँ?",
             "हाँ। आप अपने भोजन प्लान, रेसिपी और पैंट्री को टेक्स्ट, CSV या कैलेंडर फ़ाइल के रूप में डाउनलोड कर सकते हैं। अपने खाते में प्लान, पैंट्री और ग्रोसरी लिस्ट का बैकअप लेने के लिए साइन इन करें, और जब चाहें Prepd एक्सपोर्ट वापस इम्पोर्ट करें।"),
        ],
    },
    "es": {
        "file": "es/landing/index.html",
        "canonical": BASE + "/es/landing/",
        "title": "Prepd: planificador de comidas gratis, despensa y lista de compras",
        "desc": "Prepd: planificador de comidas gratis con despensa y lista de compras. Planifica tu semana y cocina sin conexión. Gratis: todo, sin muro de pago ni plan de pago.",
        "h1": [
            "Prepd, planificador",
            "de comidas gratis",
            "que empieza por",
            '<span class="hl">tu despensa.</span>',
        ],
        "lede": "Prepd es una app de planificación de comidas que mantiene tu semana, tu despensa y tu lista de compras en un solo lugar. Planifica tu semana, cocina con temporizadores y deja que tu despensa lleve la cuenta. Prepd es gratis: todas las funciones, sin muro de pago ni plan de pago.",
        "foot_free": "<strong>Prepd es gratis para siempre.</strong> Todas las funciones están disponibles para todas las cuentas. No hay muro de pago, ni plan de pago, ni planes de añadir uno.",
        "features": [
            "Plan de comidas para desayuno, comida y cena",
            "Conteo de despensa que baja cuando se come una comida",
            "Lista de compras que omite lo que ya tienes y redondea a paquetes enteros",
        ],
        "faq": [
            ("¿Qué es Prepd?",
             "Prepd es una app web gratuita de planificación de comidas. Planifica el desayuno, la comida y la cena de tu semana, deja que tu despensa lleve la cuenta y cocina con temporizadores. Prepd crea tu lista de compras a partir de tu plan semanal y tu despensa, funciona sin conexión y habla 6 idiomas."),
            ("¿Cómo funciona el plan semanal de Prepd?",
             "Prepd da un lugar al desayuno, la comida y la cena en cada día de la semana. Añade comidas a un día o planifica los siete, y mueve las comidas cuando cambie tu semana."),
            ("¿Cómo funciona el conteo de la despensa?",
             "Tu despensa lleva la cuenta de lo que tienes en casa. Cuando planificas una comida, Prepd revisa tu despensa para ver los ingredientes que necesita. Cuando marcas una comida como comida, el conteo de la despensa baja con los ingredientes que usaste."),
            ("¿Cómo funciona la lista de compras?",
             "Prepd crea tu lista de compras a partir de tu plan semanal y tu despensa. Omite lo que ya tienes y redondea cada producto restante a paquetes enteros. Puedes ver lo que tienes y lo que necesitas comprar antes de ir a la tienda."),
            ("¿Prepd tiene temporizadores de cocina?",
             "Sí. Prepd tiene temporizadores integrados para cocinar. Inicia un temporizador mientras cocinas y mantén la atención en la comida, no en el reloj. Los temporizadores también funcionan sin conexión."),
            ("¿Prepd funciona sin conexión?",
             "Sí. Prepd funciona sin conexión. Puedes planificar tu semana, revisar tu despensa y cocinar con temporizadores sin conexión. Tu plan, tu despensa y tu lista de compras se guardan en tu dispositivo."),
            ("¿Qué idiomas habla Prepd?",
             "Prepd habla 6 idiomas: inglés, chino (simplificado), hindi, español, árabe y francés."),
            ("¿Necesito una cuenta o un correo electrónico?",
             "No. Puedes abrir Prepd y empezar a planificar sin cuenta. Si creas una cuenta, es un nombre de usuario y una contraseña. No se recopila correo electrónico."),
            ("¿Cuál es la diferencia entre Cocina completa y Planificador simple?",
             "Cocina completa lleva la cuenta de tu despensa y crea tu lista de compras a partir de tu plan semanal. Planificador simple te da un plan semanal y tus propias listas de compras sin el conteo de despensa. Puedes cambiar de modo en Ajustes cuando quieras."),
            ("¿Cuánto cuesta Prepd?",
             "Prepd es gratis: todas las funciones, sin muro de pago y sin plan de pago. Todas las funciones están disponibles para todas las cuentas y no hay planes de añadir un plan de pago. Puedes abrir Prepd sin cuenta."),
            ("¿Puedo guardar una copia de mi plan?",
             "Sí. Puedes descargar una copia de tu plan de comidas, recetas y despensa en texto, CSV o un archivo de calendario. Inicia sesión para guardar tu plan, despensa y lista de compras en tu cuenta, e importa una exportación de Prepd cuando quieras."),
        ],
    },
    "ar": {
        "file": "ar/landing/index.html",
        "canonical": BASE + "/ar/landing/",
        "title": "Prepd: مخطط وجبات مجاني ومتتبع مؤونة وقائمة بقالة",
        "desc": "Prepd تطبيق مجاني لتخطيط الوجبات مع متتبع مؤونة وقائمة بقالة. خطط أسبوعك واطبخ مع المؤقتات دون اتصال. مجاني: كل الميزات، بلا جدار دفع وبلا فئة مدفوعة.",
        "h1": [
            "Prepd، مخطط الوجبات",
            "المجاني الذي يبدأ",
            '<span class="hl">من مؤونتك.</span>',
        ],
        "lede": "Prepd تطبيق لتخطيط الوجبات يجمع أسبوعك ومؤونتك وقائمة البقالة في مكان واحد. خطط أسبوعك، واطبخ مع المؤقتات، ودع مؤونتك تُحصي ما لديك. Prepd مجاني: كل الميزات، بلا جدار دفع وبلا فئة مدفوعة.",
        "foot_free": "<strong>Prepd مجاني للاستخدام إلى الأبد.</strong> كل ميزة متاحة لكل حساب. لا يوجد جدار دفع، ولا فئة مدفوعة، ولا خطة لإضافة واحدة.",
        "features": [
            "خطة وجبات للفطور والغداء والعشاء",
            "إحصاء مؤونة ينخفض عند تناول وجبة",
            "قائمة بقالة تتخطى ما تملكه وتقرّب إلى عبوات كاملة",
        ],
        "faq": [
            ("ما هي Prepd؟",
             "Prepd تطبيق ويب مجاني لتخطيط الوجبات. خطط الفطور والغداء والعشاء لأسبوعك، ودع مؤونتك تُحصي ما لديك، واطبخ مع المؤقتات. تبني Prepd قائمة البقالة من خطة أسبوعك ومؤونتك، وتعمل دون اتصال، وتتحدث 6 لغات."),
            ("كيف تعمل خطة الأسبوع في Prepd؟",
             "تعطي Prepd الفطور والغداء والعشاء مكانًا في كل يوم من أيام الأسبوع. أضف وجبات إلى يوم واحد أو خطط الأيام السبعة، ثم انقل الوجبات عندما يتغير أسبوعك."),
            ("كيف يعمل إحصاء المؤونة؟",
             "تُحصي مؤونتك ما لديك في المنزل. عندما تخطط وجبة، تتحقق Prepd من مؤونتك لمعرفة المكونات التي تحتاجها. عندما تحدد وجبة كمتناولة، ينخفض إحصاء المؤونة بمقدار المكونات التي استخدمتها."),
            ("كيف تُبنى قائمة البقالة؟",
             "تبني Prepd قائمة البقالة من خطة أسبوعك ومؤونتك. تتخطى ما تملكه بالفعل، وتقرّب كل عنصر متبقٍ إلى عبوات كاملة. يمكنك رؤية ما لديك وما تحتاج إلى شرائه قبل أن تتسوق."),
            ("هل لدى Prepd مؤقتات للطهي؟",
             "نعم. لدى Prepd مؤقتات مدمجة للطهي. ابدأ مؤقتًا أثناء الطهي وركّز على الطعام لا على الساعة. تعمل المؤقتات دون اتصال أيضًا."),
            ("هل تعمل Prepd دون اتصال؟",
             "نعم. تعمل Prepd دون اتصال. يمكنك تخطيط أسبوعك والتحقق من مؤونتك والطهي مع المؤقتات دون اتصال. تُحفظ خطتك ومؤونتك وقائمة البقالة على جهازك."),
            ("ما اللغات التي تتحدثها Prepd؟",
             "تتحدث Prepd 6 لغات: الإنجليزية والصينية (المبسطة) والهندية والإسبانية والعربية والفرنسية."),
            ("هل أحتاج إلى حساب أو بريد إلكتروني؟",
             "لا. يمكنك فتح Prepd وبدء التخطيط دون حساب. إذا أنشأت حسابًا، فهو اسم مستخدم وكلمة مرور. لا نجمع البريد الإلكتروني."),
            ("ما الفرق بين المطبخ الكامل والمخطط البسيط؟",
             "يُحصي المطبخ الكامل مؤونتك ويبني قائمة البقالة من خطة أسبوعك. يمنحك المخطط البسيط خطة أسبوع وقوائم تسوق خاصة بك دون إحصاء المؤونة. يمكنك تبديل الأوضاع في الإعدادات في أي وقت."),
            ("كم تكلفة Prepd؟",
             "Prepd مجاني: كل الميزات، بلا جدار دفع وبلا فئة مدفوعة. كل ميزة متاحة لكل حساب، ولا توجد خطة لإضافة فئة مدفوعة. يمكنك فتح Prepd دون حساب."),
            ("هل يمكنني الاحتفاظ بنسخة من خطتي؟",
             "نعم. يمكنك تنزيل نسخة من خطة وجباتك ووصفاتك ومؤونتك كنص أو CSV أو ملف تقويم. سجّل الدخول لنسخ خطتك ومؤونتك وقائمة البقالة احتياطيًا إلى حسابك، واستورد تصدير Prepd متى شئت."),
        ],
    },
    "fr": {
        "file": "fr/landing/index.html",
        "canonical": BASE + "/fr/landing/",
        "title": "Prepd : planificateur de repas gratuit, garde-manger et courses",
        "desc": "Prepd, planificateur de repas gratuit avec garde-manger et liste de courses. Planifiez votre semaine, cuisinez hors ligne. Gratuit : tout, sans paywall ni offre payante.",
        "h1": [
            "Prepd, planificateur",
            "de repas gratuit",
            "dès votre",
            '<span class="hl">garde-manger.</span>',
        ],
        "lede": "Prepd est une application de planification de repas qui réunit votre semaine, votre garde-manger et votre liste de courses au même endroit. Planifiez votre semaine, cuisinez avec des minuteurs et laissez votre garde-manger tenir le compte. Prepd est gratuit : toutes les fonctionnalités, sans paywall ni offre payante.",
        "foot_free": "<strong>Prepd est gratuit pour toujours.</strong> Chaque fonctionnalité est ouverte à chaque compte. Il n'y a pas de paywall, ni d'offre payante, et aucun projet d'en ajouter une.",
        "features": [
            "Plan de repas pour petit-déjeuner, déjeuner et dîner",
            "Comptage du garde-manger qui baisse quand un repas est mangé",
            "Liste de courses qui ignore ce que vous possédez et arrondit en packs entiers",
        ],
        "faq": [
            ("Qu'est-ce que Prepd ?",
             "Prepd est une application web gratuite de planification de repas. Planifiez le petit-déjeuner, le déjeuner et le dîner de votre semaine, laissez votre garde-manger tenir le compte et cuisinez avec des minuteurs. Prepd construit votre liste de courses à partir de votre plan de la semaine et de votre garde-manger, fonctionne hors ligne et parle 6 langues."),
            ("Comment fonctionne le plan de la semaine dans Prepd ?",
             "Prepd donne une place au petit-déjeuner, au déjeuner et au dîner pour chaque jour de la semaine. Ajoutez des repas à un jour ou planifiez les sept, puis déplacez les repas quand votre semaine change."),
            ("Comment fonctionne le comptage du garde-manger ?",
             "Votre garde-manger tient le compte de ce que vous avez à la maison. Quand vous planifiez un repas, Prepd vérifie votre garde-manger pour les ingrédients nécessaires. Quand vous marquez un repas comme mangé, le comptage du garde-manger baisse pour les ingrédients utilisés."),
            ("Comment fonctionne la liste de courses ?",
             "Prepd construit votre liste de courses à partir de votre plan de la semaine et de votre garde-manger. Elle ignore ce que vous possédez déjà et arrondit chaque article restant en packs entiers. Vous voyez ce que vous avez et ce que vous devez acheter avant de faire les courses."),
            ("Prepd a-t-il des minuteurs de cuisine ?",
             "Oui. Prepd a des minuteurs intégrés pour cuisiner. Lancez un minuteur pendant que vous cuisinez et gardez votre attention sur la nourriture, pas sur l'horloge. Les minuteurs fonctionnent aussi hors ligne."),
            ("Prepd fonctionne-t-il hors ligne ?",
             "Oui. Prepd fonctionne hors ligne. Vous pouvez planifier votre semaine, vérifier votre garde-manger et cuisiner avec des minuteurs sans connexion. Votre plan, votre garde-manger et votre liste de courses sont enregistrés sur votre appareil."),
            ("Quelles langues parle Prepd ?",
             "Prepd parle 6 langues : anglais, chinois (simplifié), hindi, espagnol, arabe et français."),
            ("Ai-je besoin d'un compte ou d'une adresse e-mail ?",
             "Non. Vous pouvez ouvrir Prepd et commencer à planifier sans compte. Si vous créez un compte, c'est un nom d'utilisateur et un mot de passe. Aucune adresse e-mail n'est collectée."),
            ("Quelle différence entre Cuisine complète et Planificateur simple ?",
             "Cuisine complète tient le compte de votre garde-manger et construit votre liste de courses à partir de votre plan de la semaine. Planificateur simple vous donne un plan de la semaine et vos propres listes de courses sans le comptage du garde-manger. Vous pouvez changer de mode dans les Réglages à tout moment."),
            ("Combien coûte Prepd ?",
             "Prepd est gratuit : toutes les fonctionnalités, sans paywall ni offre payante. Chaque fonctionnalité est ouverte à chaque compte, et il n'y a aucun projet d'ajouter une offre payante. Vous pouvez ouvrir Prepd sans compte."),
            ("Puis-je garder une copie de mon plan ?",
             "Oui. Vous pouvez télécharger une copie de votre plan de repas, de vos recettes et de votre garde-manger en texte, CSV ou fichier de calendrier. Connectez-vous pour sauvegarder votre plan, votre garde-manger et votre liste de courses dans votre compte, et importez une exportation Prepd quand vous voulez."),
        ],
    },
}

CSS = """.faq summary h2{display:inline;margin:0;max-width:none;font:inherit;line-height:inherit;letter-spacing:inherit;color:inherit;text-wrap:inherit;animation:none}
.hero-h.hero-h--long{font-size:clamp(2.15rem,4.15vw,3.65rem);line-height:1.05;letter-spacing:-.03em;text-wrap:nowrap}
html[lang="zh-Hans"] .hero:not(.hero--seo) .hero-h.hero-h--long{font-size:clamp(2.2rem,4.1vw,3.8rem);line-height:1.16;letter-spacing:0}
html[lang="hi"] .hero:not(.hero--seo) .hero-h.hero-h--long{font-size:clamp(2.1rem,3.9vw,3.6rem);line-height:1.3;letter-spacing:0}
html[lang="es"] .hero:not(.hero--seo) .hero-h.hero-h--long{font-size:clamp(2rem,3.5vw,3.35rem);line-height:1.12;letter-spacing:-.015em}
html[lang="fr"] .hero:not(.hero--seo) .hero-h.hero-h--long{font-size:clamp(2rem,3.4vw,3.25rem);line-height:1.12;letter-spacing:-.015em}
html[lang="ar"] .hero:not(.hero--seo) .hero-h.hero-h--long{font-size:clamp(2.1rem,3.8vw,3.5rem);line-height:1.3;letter-spacing:0}
@media (max-width:960px){.hero-h.hero-h--long{font-size:clamp(2.1rem,5.2vw,3.4rem)}}
@media (max-width:520px){
.hero-h.hero-h--long{font-size:clamp(1.8rem,8vw,2.45rem);line-height:1.12}
html[lang="zh-Hans"] .hero:not(.hero--seo) .hero-h.hero-h--long{font-size:clamp(1.75rem,7.4vw,2.35rem);line-height:1.2}
html[lang="hi"] .hero:not(.hero--seo) .hero-h.hero-h--long{font-size:clamp(1.65rem,6.8vw,2.2rem);line-height:1.35}
html[lang="es"] .hero:not(.hero--seo) .hero-h.hero-h--long{font-size:clamp(1.7rem,7.2vw,2.3rem);line-height:1.16}
html[lang="fr"] .hero:not(.hero--seo) .hero-h.hero-h--long{font-size:clamp(1.65rem,7vw,2.25rem);line-height:1.16}
html[lang="ar"] .hero:not(.hero--seo) .hero-h.hero-h--long{font-size:clamp(1.75rem,7.4vw,2.35rem);line-height:1.35}
}
"""

MARKER = "<!-- landing-ai-readiness -->"


def visible_text(s):
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def set_meta(page, attr, key, value, count=1):
    pat = re.compile(r'<meta ' + re.escape(attr) + r'="' + re.escape(key) + r'" content="[^"]*">')
    assert pat.search(page), "missing meta %s=%s" % (attr, key)
    return pat.sub(lambda m: '<meta %s="%s" content="%s">' % (attr, key, value), page, count=count)


def update_main(name, d):
    path = ROOT / d["file"]
    page = path.read_text(encoding="utf-8")

    page, n = re.subn(r"<title>.*?</title>", lambda m: "<title>%s</title>" % d["title"], page, count=1, flags=re.S)
    assert n == 1, name + ": title"
    page = set_meta(page, "name", "description", d["desc"])
    page = set_meta(page, "property", "og:title", d["title"])
    page = set_meta(page, "property", "og:description", d["desc"])
    page = set_meta(page, "name", "twitter:title", d["title"])
    page = set_meta(page, "name", "twitter:description", d["desc"])

    lines = "\n".join('<span class="dm-line">%s</span>' % line for line in d["h1"])
    new_h1 = '<h1 id="hero-h" class="hero-h hero-h--long">\n' + lines + "\n</h1>"
    page, n = re.subn(r'<h1 id="hero-h" class="hero-h">.*?</h1>', lambda m: new_h1, page, count=1, flags=re.S)
    assert n == 1, name + ": h1"

    page, n = re.subn(
        r'<p class="hero-lede">.*?</p>',
        lambda m: '<p class="hero-lede">%s</p>' % d["lede"],
        page,
        count=1,
        flags=re.S,
    )
    assert n == 1, name + ": hero-lede"

    page, n = re.subn(
        r'<p class="foot-free">.*?</p>',
        lambda m: '<p class="foot-free">%s</p>' % d["foot_free"],
        page,
        count=1,
        flags=re.S,
    )
    assert n == 1, name + ": foot-free"

    # Rebuild the visible FAQ as Q&A blocks with a real H2 for each question.
    sec_m = re.search(r'<section id="faq".*?</section>', page, re.S)
    assert sec_m, name + ": faq section"
    sec = sec_m.group(0)
    h2_raw = re.search(r"<h2[^>]*>.*?</h2>", sec, re.S)
    intro_m = re.search(r"<h2[^>]*>.*?</h2>\s*<p>(.*?)</p>", sec, re.S)
    assert h2_raw and intro_m, name + ": faq head"
    items = []
    for q, a in d["faq"]:
        assert '"' not in q and '"' not in a and "<" not in q and "<" not in a
        items.append(
            "<details>\n<summary><h2>%s</h2></summary>\n<p>%s</p>\n</details>"
            % (html.escape(q, quote=False), html.escape(a, quote=False))
        )
    col1 = "\n".join(items[:6])
    col2 = "\n".join(items[6:])
    new_sec = (
        '<section id="faq" class="faq chapter" aria-labelledby="faq-h">\n'
        '<div class="wrap">\n'
        '<div class="sec-head reveal">\n'
        + h2_raw.group(0)
        + "\n<p>"
        + intro_m.group(1)
        + "</p>\n</div>\n"
        '<div class="reveal">\n<div class="faq-grid">\n'
        '<div class="faq-col">\n' + col1 + "\n</div>\n"
        '<div class="faq-col">\n' + col2 + "\n</div>\n"
        "</div>\n</div>\n</div>\n</section>"
    )
    page = page[: sec_m.start()] + new_sec + page[sec_m.end():]

    # Update the JSON-LD graph (SoftwareApplication offer + FAQPage).
    ld_m = re.search(r'<script type="application/ld\+json">\s*(\{.*?\})\s*</script>', page, re.S)
    assert ld_m, name + ": json-ld"
    obj = json.loads(ld_m.group(1))
    graph = obj.get("@graph", [obj])
    sw = None
    faq_node = None
    for node in graph:
        t = node.get("@type")
        ts = t if isinstance(t, list) else [t]
        if "SoftwareApplication" in ts:
            sw = node
        if "FAQPage" in ts:
            faq_node = node
    assert sw and faq_node, name + ": json-ld nodes"
    sw["operatingSystem"] = "Web"
    sw["offers"] = {"@type": "Offer", "price": "0", "priceCurrency": "USD"}
    sw["isAccessibleForFree"] = True
    fl = sw.setdefault("featureList", [])
    for feat in d["features"]:
        if feat not in fl:
            fl.append(feat)
    faq_node["@id"] = d["canonical"] + "#faq"
    faq_node["url"] = d["canonical"]
    faq_node["mainEntity"] = [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}}
        for q, a in d["faq"]
    ]
    new_ld = '<script type="application/ld+json">\n' + json.dumps(obj, ensure_ascii=False, indent=1) + "\n</script>"
    page = page[: ld_m.start()] + new_ld + page[ld_m.end():]

    # Add the small style override once (before </head>).
    if MARKER not in page:
        style = MARKER + "\n<style>\n" + CSS + "</style>\n"
        assert "</head>" in page
        page = page.replace("</head>", style + "</head>", 1)

    path.write_text(page, encoding="utf-8")
    print("updated", d["file"])


def add_alt_faq(rel):
    path = ROOT / rel
    page = path.read_text(encoding="utf-8")
    ld_m = re.search(r'<script type="application/ld\+json">\s*(\{.*?\})\s*</script>', page, re.S)
    assert ld_m, rel + ": json-ld"
    obj = json.loads(ld_m.group(1))
    graph = obj.get("@graph")
    assert isinstance(graph, list), rel + ": expected @graph"
    for node in graph:
        t = node.get("@type")
        ts = t if isinstance(t, list) else [t]
        if "FAQPage" in ts:
            return False
    sec_m = re.search(r'<section id="faq".*?</section>', page, re.S)
    assert sec_m, rel + ": faq section"
    pairs = []
    for dm in re.finditer(r"<details>\s*<summary>(.*?)</summary>\s*(.*?)\s*</details>", sec_m.group(0), re.S):
        q = visible_text(dm.group(1))
        body = dm.group(2)
        ps = re.findall(r"<p[^>]*>(.*?)</p>", body, re.S)
        a = visible_text(" ".join(ps)) if ps else visible_text(body)
        assert q and a, rel + ": empty faq pair"
        pairs.append((q, a))
    assert pairs, rel + ": no faq pairs"
    canon = re.search(r'<link rel="canonical" href="([^"]+)">', page)
    assert canon, rel + ": canonical"
    canon = canon.group(1)
    graph.append(
        {
            "@type": "FAQPage",
            "@id": canon + "#faq",
            "url": canon,
            "mainEntity": [
                {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}}
                for q, a in pairs
            ],
        }
    )
    new_ld = '<script type="application/ld+json">\n' + json.dumps(obj, ensure_ascii=False, indent=1) + "\n</script>"
    page = page[: ld_m.start()] + new_ld + page[ld_m.end():]
    path.write_text(page, encoding="utf-8")
    print("added FAQPage to", rel)
    return True


def main():
    for name, d in LANG.items():
        update_main(name, d)
    changed = 0
    for lang in ["", "zh/", "hi/", "es/", "ar/", "fr/"]:
        for slug in [
            "mealime-alternative",
            "paprika-alternative",
            "plan-to-eat-alternative",
            "yummly-alternative",
        ]:
            rel = "%slanding/alternatives/%s.html" % (lang, slug)
            if add_alt_faq(rel):
                changed += 1
    print("alternative pages updated:", changed)


if __name__ == "__main__":
    main()
