<#--
  The layout of every Keycloak page (sign in, create an account, forgot
  password, verify email, errors), drawn like the app's own sign-in screen:
  the Home theme's sky, the scenery across the top, a frosted card with the
  travel-case mark, and the orange call to action. Keycloak's page templates
  (from the base theme) fill the card. Scripts are the base theme's own.
-->
<#import "footer.ftl" as loginFooter>
<#macro registrationLayout bodyClass="" displayInfo=false displayMessage=true displayRequiredFields=false>
<!DOCTYPE html>
<html lang="${lang}" data-theme="home" data-mode="auto"<#if realm.internationalizationEnabled> dir="${(locale.rtl)?then('rtl','ltr')}"</#if>>

<head>
    <meta charset="utf-8">
    <#if properties.meta?has_content>
        <#list properties.meta?split(' ') as meta>
            <meta name="${meta?split('==')[0]}" content="${meta?split('==')[1]}"/>
        </#list>
    </#if>
    <meta name="theme-color" content="#DCE3FA">
    <title>${title!}</title>
    <link rel="icon" type="image/svg+xml" href="${url.resourcesPath}/img/app-mark.svg">
    <link rel="preload" href="${url.resourcesPath}/fonts/plus-jakarta-sans-latin.woff2" as="font" type="font/woff2" crossorigin>
    <#if properties.styles?has_content>
        <#list properties.styles?split(' ') as style>
            <link href="${url.resourcesPath}/${style}" rel="stylesheet" />
        </#list>
    </#if>
    <#if properties.scripts?has_content>
        <#list properties.scripts?split(' ') as script>
            <script src="${url.resourcesPath}/${script}" type="text/javascript"></script>
        </#list>
    </#if>
    <script type="importmap">
        {
            "imports": {
                "rfc4648": "${url.resourcesCommonPath}/vendor/rfc4648/rfc4648.js"
            }
        }
    </script>
    <#if scripts??>
        <#list scripts as script>
            <script src="${script}" type="text/javascript"></script>
        </#list>
    </#if>
    <script type="module">
        <#outputformat "JavaScript">
        import { startSessionPolling } from ${(url.resourcesPath + "/js/authChecker.js")?c};

        startSessionPolling(
            ${url.ssoLoginInOtherTabsUrl?c}
        );
        </#outputformat>
    </script>
    <script type="module">
        document.addEventListener("click", (event) => {
            const link = event.target.closest("a[data-once-link]");

            if (!link) {
                return;
            }

            if (link.getAttribute("aria-disabled") === "true") {
                event.preventDefault();
                return;
            }

            const { disabledClass } = link.dataset;

            if (disabledClass) {
                link.classList.add(...disabledClass.trim().split(/\s+/));
            }

            link.setAttribute("role", "link");
            link.setAttribute("aria-disabled", "true");
        });
    </script>
    <#if authenticationSession??>
        <script type="module">
            <#outputformat "JavaScript">
            import { checkAuthSession } from ${(url.resourcesPath + "/js/authChecker.js")?c};

            checkAuthSession(
                ${authenticationSession.authSessionIdHash?c}
            );
            </#outputformat>
        </script>
    </#if>
</head>

<body class="${bodyClass}" data-page-id="login-${pageId}">
<div class="backdrop" aria-hidden="true"></div>
<div class="scenery-frame" aria-hidden="true">
    <img class="scenery" src="${url.resourcesPath}/img/scenery.svg" alt="">
</div>

<#-- Our own lines exist in the app's languages; other languages keep Keycloak's wording only. -->
<#assign ownWords = ["en", "sv", "ar", "fi", "fa", "fr", "de", "tr", "es", "ru"]?seq_contains((locale.currentLanguageTag)!"en")>
<main class="page">
    <header class="masthead">
        <img class="masthead-mark" src="${url.resourcesPath}/img/app-mark.svg" alt="">
        <div class="masthead-text">
            <span class="masthead-name">${realm.displayName!"Trip Organizer"}</span>
            <#if ownWords><span class="masthead-tagline">${msg("appTagline")}</span></#if>
        </div>
    </header>

    <div class="card">

        <header class="card-header">
            <#if !(auth?has_content && auth.showUsername() && !auth.showResetCredentials())>
                <h1 id="kc-page-title"><#nested "header"></h1>
                <#if pageId == "login" && ownWords>
                    <p class="lead">${msg("appSignInLead")}</p>
                <#elseif pageId == "register" && ownWords>
                    <p class="lead">${msg("appRegisterLead")}</p>
                </#if>
            <#else>
                <#nested "show-username">
                <div id="kc-username" class="attempted">
                    <span id="kc-attempted-username">${auth.attemptedUsername}</span>
                    <a id="reset-login" class="attempted-restart" href="${url.loginRestartFlowUrl}" aria-label="${msg("restartLoginTooltip")}">
                        <span class="icon icon-restart" aria-hidden="true"></span>
                        <span>${msg("restartLoginTooltip")}</span>
                    </a>
                </div>
            </#if>
            <#if displayRequiredFields>
                <p class="required-note"><span class="required">*</span> ${msg("requiredFields")}</p>
            </#if>
        </header>

        <div id="kc-content">
            <#-- App-initiated actions should not see warning messages about the need to complete the action during login. -->
            <#if displayMessage && message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
                <div class="alert alert-${message.type}" role="<#if message.type = 'error'>alert<#else>status</#if>">
                    <span class="alert-icon icon icon-${message.type}" aria-hidden="true"></span>
                    <span class="alert-text">${kcSanitize(message.summary)?no_esc}</span>
                </div>
            </#if>

            <#nested "form">

            <#if auth?has_content && auth.showTryAnotherWayLink()>
                <form id="kc-select-try-another-way-form" action="${url.loginAction}" method="post" class="form-links centered">
                    <input type="hidden" name="tryAnotherWay" value="on"/>
                    <a href="#" id="try-another-way"
                       onclick="document.forms['kc-select-try-another-way-form'].requestSubmit();return false;">${msg("doTryAnotherWay")}</a>
                </form>
            </#if>

            <#if switchOrganizationEnabled?? && switchOrganizationEnabled>
                <form id="kc-switch-organization-form" action="${url.loginAction}" method="post" class="form-links centered">
                    <input type="hidden" name="switchOrganization" value="true"/>
                    <a href="#" id="switch-organization"
                       onclick="document.forms['kc-switch-organization-form'].requestSubmit();return false;">${msg("doSwitchOrganization")}</a>
                </form>
            </#if>

            <#nested "socialProviders">

            <#if displayInfo>
                <div id="kc-info" class="info">
                    <#nested "info">
                </div>
            </#if>
        </div>

        <@loginFooter.content/>
    </div>

    <#if realm.internationalizationEnabled && locale.supported?size gt 1>
        <nav id="kc-locale" class="languages" aria-label="${msg("languages")}">
            <ul>
                <#list locale.supported as l>
                    <li>
                        <a href="${l.url}" lang="${l.languageTag}"<#if l.languageTag == locale.currentLanguageTag> aria-current="true"</#if>>${l.label}</a>
                    </li>
                </#list>
            </ul>
        </nav>
    </#if>
</main>
</body>
</html>
</#macro>
