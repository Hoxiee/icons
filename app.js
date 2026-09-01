const jsonURL = 'https://raw.githubusercontent.com/icon11-community/Folder-Ico/main/Folder11.json';
        const categoriesURL = 'https://raw.githubusercontent.com/icon11-community/Folder-Ico/main/metadata/categories.json';
        let iconsCache = [];
        let categoriesCache = [];
        let categoryById = new Map();
        let visibleCategoryDefinitions = [];
        let categoryCountsCache = {};
        let expandedCategoryPath = [];
        let searchIndexCache = new Map();
        let searchScoreCache = new Map();
        let currentPage = 0;
        const iconsPerPage = 48;
        let currentSortOption = 'sort';
        let currentSearchTerm = '';
        let currentAuthorFilter = '';
        let currentCategoryFilter = '';

        let dialogIconsCache = [];
        let dialogCurrentPage = 0;
        const dialogIconsPerPage = 48;

        let currentActiveAuthor = '';
        let currentExpandedCard = null;

        const searchAliasGroups = [
            ['js', 'javascript'],
            ['ts', 'typescript'],
            ['py', 'python'],
            ['cs', 'csharp', 'c#', 'dotnet', '.net'],
            ['cpp', 'c++', 'cplusplus'],
            ['golang', 'go'],
            ['vscode', 'vs code', 'visual studio code', 'vsc'],
            ['vs', 'visual studio'],
            ['ps', 'photoshop', 'power shell', 'powershell'],
            ['ae', 'after effects', 'after effect'],
            ['pr', 'premiere pro', 'adobe premiere'],
            ['ai', 'artificial intelligence', 'adobe illustrator', 'illustrator'],
            ['db', 'database'],
            ['os', 'operating system'],
            ['dev', 'development', 'developer'],
            ['ml', 'machine learning'],
            ['llm', 'large language model'],
            ['yt', 'youtube'],
            ['ig', 'instagram'],
            ['fb', 'facebook'],
            ['wa', 'whatsapp'],
            ['gh', 'github'],
            ['gdrive', 'google drive'],
            ['onedrive', 'one drive'],
            ['ms', 'microsoft']
        ];
        const searchAliasMap = buildSearchAliasMap(searchAliasGroups);

        function debounce(func, delay) {
            let timeout;
            return function (...args) {
                clearTimeout(timeout);
                timeout = setTimeout(() => func.apply(this, args), delay);
            };
        }

        /* --- FUNGSI ACCORDION SIDEBAR --- */
        function toggleSidebarSection(contentId, headerElement) {
            const content = document.getElementById(contentId);
            const arrow = headerElement.querySelector('.section-arrow');
            
            if (content.classList.contains('collapsed')) {
                // Buka
                content.classList.remove('collapsed');
                arrow.classList.add('open');
            } else {
                // Tutup
                content.classList.add('collapsed');
                arrow.classList.remove('open');
            }
        }

        /* --- MENAMPILKAN AUTHOR DI DALAM ACCORDION --- */
        function populateSidebar() {
            const authorsContent = document.getElementById('authors-content');
            const categoriesContent = document.getElementById('categories-content');
            authorsContent.innerHTML = '';
            categoriesContent.innerHTML = '';
            
            document.getElementById('btn-all-icons').classList.toggle(
                'active',
                !currentAuthorFilter && !currentCategoryFilter
            );

            // Count author contribution by current icon + its history.
            // Jadi jika icon dulu dibuat Author A, lalu diupdate Author B,
            // icon tetap muncul di kategori Author A dan Author B, tapi tidak dobel.
            const authorCounts = {};
            iconsCache
                .filter(icon => !icon.is_history)
                .forEach(icon => {
                    getIconAuthors(icon).forEach(author => {
                        authorCounts[author.name] = (authorCounts[author.name] || 0) + 1;
                    });
                });

            const sortedAuthors = Object.keys(authorCounts).sort((a, b) => authorCounts[b] - authorCounts[a]);

            sortedAuthors.forEach(author => {
                const item = document.createElement('div');
                item.className = 'sidebar-item';
                item.innerHTML = `
                    <span class="sidebar-item-text" title="${author}">${author}</span>
                    <span class="sidebar-badge">${authorCounts[author]}</span>
                `;
                item.onclick = () => selectSidebarAuthor(author, item);
                authorsContent.appendChild(item);
            });

            const categoryCounts = {};
            iconsCache
                .filter(icon => !icon.is_history)
                .forEach(icon => {
                    getIconCategories(icon).forEach(categoryId => {
                        categoryCounts[categoryId] = (categoryCounts[categoryId] || 0) + 1;
                    });
                });

            categoryCountsCache = categoryCounts;
            visibleCategoryDefinitions = getVisibleCategoryDefinitions(categoryCounts);
            renderCategorySidebar();
        }

        function renderCategorySidebar() {
            const categoriesContent = document.getElementById('categories-content');
            categoriesContent.innerHTML = '';

            const visibleIds = new Set(
                visibleCategoryDefinitions
                    .filter(category => !category.parent || expandedCategoryPath.includes(category.parent))
                    .map(category => category.id)
            );

            visibleCategoryDefinitions
                .filter(category => visibleIds.has(category.id))
                .forEach(category => {
                const item = document.createElement('div');
                const depth = getCategoryDepth(category.id);
                const hasChildren = visibleCategoryDefinitions.some(candidate => candidate.parent === category.id);
                const isExpanded = expandedCategoryPath.includes(category.id);

                item.className = [
                    'sidebar-item',
                    'category-item',
                    hasChildren ? 'category-parent' : '',
                    isExpanded ? 'expanded' : '',
                    currentCategoryFilter === category.id ? 'active' : ''
                ].filter(Boolean).join(' ');
                item.dataset.categoryId = category.id;
                item.dataset.categoryDepth = depth;
                item.style.setProperty('--category-indent', `${depth * 12}px`);
                item.title = getCategoryPathLabel(category.id);

                const label = document.createElement('span');
                label.className = 'sidebar-item-text';
                label.textContent = category.name || formatCategoryName(category.id);

                const itemMeta = document.createElement('span');
                itemMeta.className = 'category-item-meta';

                if (hasChildren) {
                    const indicator = document.createElement('span');
                    indicator.className = 'category-expand-indicator';
                    indicator.textContent = '›';
                    indicator.setAttribute('aria-hidden', 'true');
                    itemMeta.appendChild(indicator);
                }

                const badge = document.createElement('span');
                badge.className = 'sidebar-badge';
                badge.textContent = categoryCountsCache[category.id] || 0;

                itemMeta.appendChild(badge);
                item.append(label, itemMeta);
                item.onclick = () => selectSidebarCategory(category.id);
                categoriesContent.appendChild(item);
            });
        }

        /* --- FUNGSI KLIK PADA ITEM SIDEBAR --- */
        function selectSidebarAuthor(author, element) {
            currentAuthorFilter = author;
            currentCategoryFilter = '';
            expandedCategoryPath = [];
            
            document.querySelectorAll('.sidebar-item').forEach(el => el.classList.remove('active'));
            element.classList.add('active');
            renderCategorySidebar();
            
            filterIcons(currentSearchTerm);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        function selectSidebarCategory(categoryId) {
            currentCategoryFilter = categoryId;
            currentAuthorFilter = '';

            const hasChildren = visibleCategoryDefinitions.some(
                category => category.parent === categoryId
            );
            const isExpanded = expandedCategoryPath.includes(categoryId);
            const ancestry = getCategoryAncestry(categoryId);

            // Klik pertama membuka anak langsung. Klik lagi pada kategori yang
            // sama menutup seluruh level setelahnya, tetapi filter grid tetap.
            expandedCategoryPath = hasChildren && isExpanded
                ? ancestry.slice(0, -1)
                : ancestry;

            document.querySelectorAll('.sidebar-item').forEach(el => el.classList.remove('active'));
            renderCategorySidebar();

            filterIcons(currentSearchTerm);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        function getCategoryAncestry(categoryId) {
            const ancestry = [];
            let current = categoryById.get(categoryId);
            const visited = new Set();
            while (current && !visited.has(current.id)) {
                visited.add(current.id);
                ancestry.unshift(current.id);
                current = current.parent ? categoryById.get(current.parent) : null;
            }
            return ancestry;
        }

        function getIconCategories(icon) {
            const values = Array.isArray(icon?.categories)
                ? icon.categories
                : (icon?.category ? [icon.category] : []);
            return [...new Set(values.filter(Boolean))];
        }

        function iconBelongsToCategory(icon, categoryId) {
            return !categoryId || getIconCategories(icon).includes(categoryId);
        }

        function formatCategoryName(categoryId) {
            return String(categoryId || '')
                .split('.')
                .pop()
                .replace(/[-_]/g, ' ')
                .replace(/\b\w/g, char => char.toUpperCase());
        }

        function getCategoryDepth(categoryId) {
            let depth = 0;
            let current = categoryById.get(categoryId);
            const visited = new Set();
            while (current?.parent && !visited.has(current.id)) {
                visited.add(current.id);
                depth += 1;
                current = categoryById.get(current.parent);
            }
            return depth;
        }

        function getCategoryPathLabel(categoryId) {
            const labels = [];
            let current = categoryById.get(categoryId);
            const visited = new Set();
            while (current && !visited.has(current.id)) {
                visited.add(current.id);
                labels.unshift(current.name || formatCategoryName(current.id));
                current = current.parent ? categoryById.get(current.parent) : null;
            }
            return labels.length ? labels.join(' › ') : formatCategoryName(categoryId);
        }

        function getVisibleCategoryDefinitions(categoryCounts) {
            const known = categoriesCache
                .filter(category => category?.id && categoryCounts[category.id] > 0);
            const knownIds = new Set(known.map(category => category.id));
            const unknown = Object.keys(categoryCounts)
                .filter(categoryId => !knownIds.has(categoryId))
                .sort((a, b) => a.localeCompare(b))
                .map(categoryId => ({
                    id: categoryId,
                    name: formatCategoryName(categoryId),
                    parent: null
                }));
            return orderCategoriesAsTree([...known, ...unknown]);
        }

        function normalizeSearchValue(value) {
            return String(value ?? '')
                .normalize('NFKD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/[_./\\-]+/g, ' ')
                .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
                .replace(/\s+/g, ' ')
                .trim()
                .toLowerCase();
        }

        function buildSearchAliasMap(groups) {
            const aliasMap = new Map();
            groups.forEach(group => {
                const normalizedGroup = [...new Set(group.map(normalizeSearchValue).filter(Boolean))];
                normalizedGroup.forEach(alias => {
                    const existing = aliasMap.get(alias) || [];
                    aliasMap.set(alias, [...new Set([...existing, ...normalizedGroup])]);
                });
            });
            return aliasMap;
        }

        function getSearchAcronyms(value) {
            const words = normalizeSearchValue(value)
                .split(' ')
                .filter(word => word && !['and', 'the', 'of', 'for', 'with'].includes(word));
            if (!words.length) return [];

            const results = new Set();
            if (words.length > 1) results.add(words.map(word => word[0]).join(''));
            results.add(words.join(''));
            return [...results].filter(result => result.length > 1);
        }

        function buildSearchIndex() {
            searchIndexCache = new Map();
            iconsCache
                .filter(icon => !icon.is_history)
                .forEach(icon => {
                    const categoryIds = getIconCategories(icon);
                    const categoryDetails = categoryIds
                        .map(categoryId => categoryById.get(categoryId))
                        .filter(Boolean);
                    const authorNames = getIconAuthors(icon).map(author => author.name);
                    const formattedName = formatIconName(icon.name);
                    const categoryNames = categoryDetails.map(category => category.name);
                    const categoryDescriptions = categoryDetails.map(category => category.description);
                    const categoryPaths = categoryIds.map(getCategoryPathLabel);
                    const acronyms = [
                        ...getSearchAcronyms(formattedName),
                        ...categoryNames.flatMap(getSearchAcronyms)
                    ];

                    searchIndexCache.set(icon, [
                        { text: normalizeSearchValue(formattedName), weight: 120 },
                        { text: normalizeSearchValue(icon.name), weight: 115 },
                        { text: normalizeSearchValue((icon.tags || []).join(' ')), weight: 95 },
                        { text: normalizeSearchValue(categoryNames.join(' ')), weight: 80 },
                        { text: normalizeSearchValue(categoryIds.join(' ')), weight: 75 },
                        { text: normalizeSearchValue(categoryPaths.join(' ')), weight: 70 },
                        { text: normalizeSearchValue(categoryDescriptions.join(' ')), weight: 55 },
                        { text: normalizeSearchValue(authorNames.join(' ')), weight: 50 },
                        { text: normalizeSearchValue(acronyms.join(' ')), weight: 105 }
                    ].filter(field => field.text));
                });
        }

        function parseSearchQuery(query) {
            const parts = String(query || '').match(/-?"[^"]+"|-?\S+/g) || [];
            return parts
                .map(part => {
                    const excluded = part.startsWith('-');
                    const raw = excluded ? part.slice(1) : part;
                    const quoted = raw.startsWith('"') && raw.endsWith('"');
                    const value = normalizeSearchValue(quoted ? raw.slice(1, -1) : raw);
                    return { value, excluded, quoted };
                })
                .filter(part => part.value);
        }

        function expandSearchTerm(term) {
            const aliases = searchAliasMap.get(term.value) || [];
            return [...new Set([term.value, ...aliases])];
        }

        function levenshteinDistance(left, right) {
            if (left === right) return 0;
            if (!left.length) return right.length;
            if (!right.length) return left.length;

            let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
            for (let leftIndex = 1; leftIndex <= left.length; leftIndex++) {
                const current = [leftIndex];
                for (let rightIndex = 1; rightIndex <= right.length; rightIndex++) {
                    const substitutionCost = left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1;
                    current[rightIndex] = Math.min(
                        current[rightIndex - 1] + 1,
                        previous[rightIndex] + 1,
                        previous[rightIndex - 1] + substitutionCost
                    );
                }
                previous = current;
            }
            return previous[right.length];
        }

        function scoreSearchVariant(field, variant, allowFuzzy = true) {
            const words = field.text.split(' ');
            if (field.text === variant) return field.weight + 80;
            if (words.includes(variant)) return field.weight + 60;
            if (field.text.includes(variant)) return field.weight + 35;
            if (variant.length >= 2 && words.some(word => word.startsWith(variant))) {
                return field.weight + 20;
            }

            if (allowFuzzy && variant.length >= 4 && !variant.includes(' ')) {
                const maxDistance = variant.length >= 8 ? 2 : 1;
                const fuzzyMatch = words.some(word =>
                    Math.abs(word.length - variant.length) <= maxDistance &&
                    levenshteinDistance(word, variant) <= maxDistance
                );
                if (fuzzyMatch) return Math.max(10, field.weight - 20);
            }
            return 0;
        }

        function scoreIconSearch(icon, parsedQuery) {
            if (!parsedQuery.length) return 0;
            const fields = searchIndexCache.get(icon) || [];
            let totalScore = 0;

            for (const term of parsedQuery) {
                const variants = expandSearchTerm(term);
                let bestScore = 0;
                fields.forEach(field => {
                    variants.forEach(variant => {
                        bestScore = Math.max(
                            bestScore,
                            scoreSearchVariant(field, variant, !term.excluded)
                        );
                    });
                });

                if (term.excluded) {
                    if (bestScore > 0) return -1;
                    continue;
                }
                if (bestScore === 0) return -1;
                totalScore += bestScore;
            }
            return totalScore;
        }

        function orderCategoriesAsTree(categories) {
            const categoryIds = new Set(categories.map(category => category.id));
            const childrenByParent = new Map();
            const sourceOrder = new Map(
                categories.map((category, index) => [category.id, index])
            );

            categories.forEach(category => {
                const parentId = category.parent && categoryIds.has(category.parent)
                    ? category.parent
                    : null;
                if (!childrenByParent.has(parentId)) {
                    childrenByParent.set(parentId, []);
                }
                childrenByParent.get(parentId).push(category);
            });

            childrenByParent.forEach(children => {
                children.sort(
                    (a, b) => sourceOrder.get(a.id) - sourceOrder.get(b.id)
                );
            });

            const ordered = [];
            const visited = new Set();
            const appendBranch = category => {
                if (!category || visited.has(category.id)) return;
                visited.add(category.id);
                ordered.push(category);
                (childrenByParent.get(category.id) || []).forEach(appendBranch);
            };

            (childrenByParent.get(null) || []).forEach(appendBranch);

            // Safety for malformed taxonomy cycles/orphans: keep them visible,
            // but never duplicate a category.
            categories.forEach(appendBranch);
            return ordered;
        }


        function escapeHTML(value) {
            return String(value ?? '').replace(/[&<>"']/g, char => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#039;'
            }[char]));
        }

        function getAuthorIdentity(sourceIcon, fallbackAuthorName, fallbackAuthorLink, fallbackAuthorProfile) {
            const name = sourceIcon?.author || fallbackAuthorName || 'Community';
            const link = sourceIcon?.author_link || fallbackAuthorLink || sourceIcon?.author || 'https://github.com/icon11-community';
            const profile = sourceIcon?.author_profile || fallbackAuthorProfile || 'https://raw.githubusercontent.com/icon11-community/Folder-Ico/main/ico/folder11.ico';
            return { name, link, profile };
        }

        function getUniqueAuthorTimeline(icon, historyData) {
            const currentAuthor = getAuthorIdentity(icon, null, null, null);
            const sortedHistory = [...historyData].sort((a, b) => new Date(a.date) - new Date(b.date));

            // Urutan: author lama -> author baru/current. Duplikat author/profile dibuang.
            const timeline = [...sortedHistory.map(h => getAuthorIdentity(h, currentAuthor.name, currentAuthor.link, currentAuthor.profile)), currentAuthor];
            const seen = new Set();
            const unique = [];

            timeline.forEach(author => {
                const key = `${author.name}`.trim().toLowerCase() + '|' + `${author.profile}`.trim().toLowerCase();
                if (!seen.has(key)) {
                    seen.add(key);
                    unique.push(author);
                }
            });

            return unique;
        }

        function getIconHistory(iconName) {
            return iconsCache.filter(h => h.name === iconName && h.is_history === true);
        }

        function getIconAuthors(icon) {
            return getUniqueAuthorTimeline(icon, getIconHistory(icon.name));
        }

        function iconBelongsToAuthor(icon, authorName) {
            if (!authorName) return true;
            const target = String(authorName).trim().toLowerCase();
            return getIconAuthors(icon).some(author => String(author.name).trim().toLowerCase() === target);
        }

        function buildAuthorAvatarStackHTML(authors) {
            if (!authors || authors.length === 0) return { html: '', visibleAuthors: [] };

            let visibleAuthors = authors;
            let hasMore = false;

            // Maksimal 3 slot: author lama, titik tiga di tengah, author terbaru.
            if (authors.length > 3) {
                visibleAuthors = [authors[0], authors[authors.length - 1]];
                hasMore = true;
            }

            const avatarItems = [];
            if (hasMore) {
                avatarItems.push({ type: 'author', author: visibleAuthors[0], originalIndex: 0 });
                avatarItems.push({ type: 'more' });
                avatarItems.push({ type: 'author', author: visibleAuthors[1], originalIndex: authors.length - 1 });
            } else {
                visibleAuthors.forEach((author, index) => avatarItems.push({ type: 'author', author, originalIndex: index }));
            }

            const html = `
                <div class="author-avatar-stack" aria-label="Author history">
                    ${avatarItems.map((item, index) => {
                        if (item.type === 'more') {
                            return `<span class="author-avatar-more" title="${authors.length - 2} more author(s)">…</span>`;
                        }

                        const safeName = escapeHTML(item.author.name);
                        const safeProfile = escapeHTML(item.author.profile);
                        const zIndex = 10 + index;
                        return `
                            <div class="author-avatar-link" data-author-stack-index="${item.originalIndex}" title="View icons by ${safeName}" role="button" style="z-index: ${zIndex};">
                                <img src="${safeProfile}" alt="${safeName}" class="author-avatar" onerror="this.src='https://raw.githubusercontent.com/icon11-community/Folder-Ico/main/ico/folder11.ico'">
                            </div>
                        `;
                    }).join('')}
                </div>
            `;

            return { html, visibleAuthors };
        }

        /* --- REUSABLE GRID ITEM BUILDER FOR HISTORY --- */
        function createHistoryItemElement(hIcon, fallbackAuthorName, fallbackAuthorProfile) {
            const iconItem = document.createElement('div');
            iconItem.classList.add('icon-item');
            
            const authorName = hIcon.author || fallbackAuthorName || 'Community';
            const authorProfile = hIcon.author_profile || fallbackAuthorProfile || 'https://raw.githubusercontent.com/icon11-community/Folder-Ico/main/ico/folder11.ico';
            const formattedName = formatIconName(hIcon.name);

            const avatarHtml = `
            <div class="author-avatar-link" title="View icons by ${authorName}">
                <img src="${authorProfile}" alt="${authorName}" class="author-avatar" onerror="this.src='https://raw.githubusercontent.com/icon11-community/Folder-Ico/main/ico/folder11.ico'">
            </div>`;

            iconItem.innerHTML = `
                ${avatarHtml}
                <button class="open-btn" title="Open icon in new tab" aria-label="Open icon in new tab">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="currentColor"><g stroke-width="0"></g><g stroke-linecap="round" stroke-linejoin="round"></g><path d="M10.0002 5H8.2002C7.08009 5 6.51962 5 6.0918 5.21799C5.71547 5.40973 5.40973 5.71547 5.21799 6.0918C5 6.51962 5 7.08009 5 8.2002V15.8002C5 16.9203 5 17.4801 5.21799 17.9079C5.40973 18.2842 5.71547 18.5905 6.0918 18.7822C6.5192 19 7.07899 19 8.19691 19H15.8031C16.921 19 17.48 19 17.9074 18.7822C18.2837 18.5905 18.5905 18.2839 18.7822 17.9076C19 17.4802 19 16.921 19 15.8031V14M20 9V4M20 4H15M20 4L13 11" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>
                </button>
                <button class="download-btn" title="Download icon" aria-label="Download icon">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><g stroke-width="0"></g><g stroke-linecap="round" stroke-linejoin="round"></g><path d="M6 21H18M12 3V17M12 17L17 12M12 17L7 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>
                </button>
                <div class="icon-image-container">
                    <canvas width="96" height="96"></canvas>
                    ${hIcon.small_svg_url && hIcon.small_svg_url !== "" ? `<canvas width="44" height="44" class="small-image"></canvas>` : ''}
                </div>
                <p class="icon-name" title="${formattedName}">${formattedName}</p>
                <div class="details">
                    <div class="details-subcontainer">
                        <span class="details-text">Status:</span>
                        <span class="details-value" style="color: var(--secondary-text-color); font-style: italic;">Older Version</span>
                    </div>
                    <div class="details-subcontainer">
                        <span class="details-text">Size:</span>
                        <span class="details-value">${(parseInt(hIcon.size) / (1024 * 1024)).toFixed(2)} MB</span>
                    </div>
                    <div class="details-subcontainer">
                        <span class="details-text">Date:</span>
                        <span class="details-value">${new Date(hIcon.date).toLocaleDateString()}</span>
                    </div>
                </div>
            `;

            const mainCanvas = iconItem.querySelector('canvas');
            const mainCtx = mainCanvas.getContext('2d');
            const mainImg = new Image();
            mainImg.crossOrigin = "Anonymous"; 
            mainImg.onload = () => { mainCtx.drawImage(mainImg, 0, 0, 96, 96); };
            mainImg.src = hIcon.url_icon;

            if (hIcon.small_svg_url) {
                const smallCanvas = iconItem.querySelector('.small-image');
                const smallCtx = smallCanvas.getContext('2d');
                const smallImg = new Image();
                smallImg.crossOrigin = "Anonymous";
                smallImg.onload = () => { smallCtx.drawImage(smallImg, 0, 0, 44, 44); };
                smallImg.src = hIcon.small_svg_url;
            }

            const openBtn = iconItem.querySelector('.open-btn');
            openBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                openIcon(hIcon.url_icon);
            });

            const dlBtn = iconItem.querySelector('.download-btn');
            dlBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                if (dlBtn.disabled) return;
                const originalHTML = dlBtn.innerHTML;
                dlBtn.disabled = true;
                dlBtn.classList.add('disabled');
                const success = await downloadIcon(hIcon.url_icon, hIcon.name + "_history");
                if(success) {
                    dlBtn.classList.add('downloaded');
                    dlBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="currentColor"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
                    setTimeout(() => {
                        dlBtn.classList.remove('downloaded');
                        dlBtn.innerHTML = originalHTML;
                        dlBtn.disabled = false;
                        dlBtn.classList.remove('disabled');
                    }, 2000);
                } else {
                    setTimeout(() => { dlBtn.disabled = false; dlBtn.classList.remove('disabled'); }, 1200);
                }
            });

            iconItem.addEventListener('click', () => showDetails(iconItem));
            return iconItem;
        }

        /* --- DIALOG EVENT LISTENERS --- */
        document.addEventListener('DOMContentLoaded', () => {
            const promoDialog = document.getElementById('promo-dialog-overlay');
            const closePromoBtn = document.getElementById('close-promo-dialog-btn');

            setTimeout(() => { promoDialog.classList.add('show'); }, 500);
            closePromoBtn.addEventListener('click', () => promoDialog.classList.remove('show'));
            promoDialog.addEventListener('click', (e) => {
                if(e.target === promoDialog) promoDialog.classList.remove('show');
            });

            const authorDialog = document.getElementById('author-dialog-overlay');
            const closeAuthorBtn = document.getElementById('close-author-dialog-btn');

            closeAuthorBtn.addEventListener('click', () => {
                authorDialog.classList.remove('show');
                document.getElementById('author-icons-container').innerHTML = '';
                document.getElementById('author-history-container').innerHTML = '';
            });
            authorDialog.addEventListener('click', (e) => {
                if(e.target === authorDialog) {
                    authorDialog.classList.remove('show');
                    document.getElementById('author-icons-container').innerHTML = '';
                    document.getElementById('author-history-container').innerHTML = '';
                }
            });

            const tabs = document.querySelectorAll('#author-tabs .fluent-tab');
            tabs.forEach(tab => {
                tab.addEventListener('click', function() {
                    const targetTab = this.getAttribute('data-tab');
                    switchAuthorTab(targetTab);
                });
            });

            const historyDialog = document.getElementById('history-dialog-overlay');
            const closeHistoryBtn = document.getElementById('close-history-dialog-btn');

            closeHistoryBtn.addEventListener('click', () => {
                historyDialog.classList.remove('show');
                document.getElementById('history-list-container').innerHTML = '';
            });
            historyDialog.addEventListener('click', (e) => {
                if(e.target === historyDialog) {
                    historyDialog.classList.remove('show');
                    document.getElementById('history-list-container').innerHTML = '';
                }
            });

            document.getElementById('dialog-scroll-area').addEventListener('scroll', function() {
                const currentTabActive = document.querySelector('#author-tabs .fluent-tab[data-tab="current"]').classList.contains('active');
                if (currentTabActive) {
                    if (this.scrollTop + this.clientHeight >= this.scrollHeight - 48) {
                        if ((dialogCurrentPage + 1) * dialogIconsPerPage < dialogIconsCache.length) {
                            dialogCurrentPage++;
                            displayDialogIcons();
                        }
                    }
                }
            });
        });

        /* --- SWITCH AUTHOR TAB --- */
        function switchAuthorTab(tabName) {
            document.querySelectorAll('#author-tabs .fluent-tab').forEach(tab => {
                if (tab.getAttribute('data-tab') === tabName) {
                    tab.classList.add('active');
                } else {
                    tab.classList.remove('active');
                }
            });

            document.querySelectorAll('.tab-pane').forEach(pane => {
                if (pane.id === `author-tab-${tabName}`) {
                    pane.classList.add('active');
                } else {
                    pane.classList.remove('active');
                }
            });

            const countEl = document.getElementById('author-dialog-count');
            if (tabName === 'current') {
                countEl.textContent = `${dialogIconsCache.length} current icons`;
            } else {
                const historyCount = document.getElementById('author-history-container').children.length;
                countEl.textContent = `${historyCount} older versions`;
            }
        }

        /* --- HISTORY DIALOG FUNCTION --- */
        function openHistoryDialog(iconName, historyData) {
            const dialog = document.getElementById('history-dialog-overlay');
            dialog.querySelector('.fluent-dialog').classList.add('wide-dialog'); 
            
            const formattedName = formatIconName(iconName);
            document.getElementById('history-dialog-title').textContent = `History: ${formattedName}`;
            
            const container = document.getElementById('history-list-container');
            container.innerHTML = '';
            
            const sortedHistory = historyData.sort((a, b) => new Date(b.date) - new Date(a.date));
            
            sortedHistory.forEach(hIcon => {
                container.appendChild(createHistoryItemElement(hIcon, null, null));
            });
            
            dialog.classList.add('show');
        }

        /* --- AUTHOR DIALOG FUNCTION --- */
        function openAuthorDialog(authorName, authorLink, authorProfile) {
            currentActiveAuthor = authorName;

            document.getElementById('author-dialog-name').textContent = authorName;
            document.getElementById('author-dialog-link').href = authorLink;
            document.getElementById('author-dialog-avatar').src = authorProfile;

            // Current Tab Data
            // Menampilkan semua icon yang pernah dimiliki/dikontribusikan author ini,
            // termasuk icon yang versi current-nya sudah diupdate author lain.
            dialogIconsCache = iconsCache.filter(icon => {
                return !icon.is_history && iconBelongsToAuthor(icon, authorName);
            });
            const currentContainer = document.getElementById('author-icons-container');
            currentContainer.innerHTML = ''; 
            dialogCurrentPage = 0; 
            displayDialogIcons();

            // History Tab Data
            const authorHistoryIcons = iconsCache.filter(icon => {
                const iName = icon.author || 'Community';
                return iName === authorName && icon.is_history;
            });
            const histContainer = document.getElementById('author-history-container');
            histContainer.innerHTML = '';
            const sortedHistory = authorHistoryIcons.sort((a, b) => new Date(b.date) - new Date(a.date));
            sortedHistory.forEach(hIcon => {
                histContainer.appendChild(createHistoryItemElement(hIcon, authorName, authorProfile));
            });

            switchAuthorTab('current');
            document.getElementById('author-dialog-overlay').classList.add('show');
        }

        function displayDialogIcons() {
            const container = document.getElementById('author-icons-container');
            const start = dialogCurrentPage * dialogIconsPerPage;
            const end = start + dialogIconsPerPage;
            const iconsToShow = dialogIconsCache.slice(start, end);
            
            iconsToShow.forEach(icon => {
                container.appendChild(createIconElement(icon, false));
            });
        }

        /* --- CUSTOM COMBOBOX LOGIC --- */
        const customSelectWrapper = document.getElementById('custom-sort');
        const customSelectTrigger = customSelectWrapper.querySelector('.custom-select-trigger');
        const customOptions = customSelectWrapper.querySelectorAll('.custom-option');
        const customSelectText = customSelectWrapper.querySelector('.custom-select-text');
        const searchContainer = document.getElementById('search-container');

        customSelectTrigger.addEventListener('click', (e) => {
            e.stopPropagation();
            customSelectWrapper.classList.toggle('open');
        });

        const searchInput = document.getElementById('search-bar');
        searchInput.addEventListener('focus', () => searchContainer.classList.add('focus-within'));
        searchInput.addEventListener('blur', () => searchContainer.classList.remove('focus-within'));

        customOptions.forEach(option => {
            option.addEventListener('click', function(e) {
                e.stopPropagation();
                customOptions.forEach(opt => opt.classList.remove('selected'));
                this.classList.add('selected');
                
                const value = this.getAttribute('data-value');
                customSelectText.textContent = this.textContent;
                customSelectWrapper.classList.remove('open');
                sortIcons(value);
            });
        });

        document.addEventListener('click', (e) => {
            if (!customSelectWrapper.contains(e.target)) customSelectWrapper.classList.remove('open');
        });

        /* --- MAIN GALLERY LOGIC --- */
        window.addEventListener('scroll', () => {
            const scrollToTopBtn = document.getElementById('scroll-to-top-btn');
            if (document.documentElement.scrollTop > 100) scrollToTopBtn.classList.add('show');
            else scrollToTopBtn.classList.remove('show');
        });

        document.getElementById('scroll-to-top-btn').addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });

        async function fetchIcons() {
            displaySkeletons(6, document.getElementById('icons-container'));
            try {
                const [response, categoriesResponse] = await Promise.all([
                    fetch(jsonURL),
                    fetch(categoriesURL).catch(() => null)
                ]);
                if (!response.ok) throw new Error(`Icon catalog request failed: ${response.status}`);
                const data = await response.json();
                iconsCache = data.icons;

                if (categoriesResponse?.ok) {
                    const categoriesData = await categoriesResponse.json();
                    categoriesCache = Array.isArray(categoriesData.categories)
                        ? categoriesData.categories
                        : [];
                } else {
                    categoriesCache = [];
                }
                categoryById = new Map(categoriesCache.map(category => [category.id, category]));
                buildSearchIndex();
                
                populateSidebar();
                
                const currentIconsCount = iconsCache.filter(i => !i.is_history).length;
                updatePageTitleAndMeta(currentIconsCount);
                
                displayIcons();
            } catch (error) {
                console.error('Error fetching icons:', error);
                clearSkeletons(document.getElementById('icons-container'));
            }
        }

        function filterIcons(searchTerm) {
            currentSearchTerm = searchTerm;
            let filteredIcons = getFilteredIcons();
            filteredIcons = sortIconsInternal(filteredIcons, currentSortOption);
            currentPage = 0;
            displayIcons(filteredIcons, true);
        }

        function getFilteredIcons() {
            const normalizedSearch = currentSearchTerm.trim().toLowerCase();
            const parsedQuery = parseSearchQuery(currentSearchTerm);
            searchScoreCache = new Map();
            return iconsCache.filter(icon => {
                if (icon.is_history) return false;

                const searchScore = normalizedSearch
                    ? scoreIconSearch(icon, parsedQuery)
                    : 0;
                searchScoreCache.set(icon, searchScore);
                const searchMatch = !normalizedSearch || searchScore >= 0;
                const authorMatch = iconBelongsToAuthor(icon, currentAuthorFilter);
                const categoryMatch = iconBelongsToCategory(icon, currentCategoryFilter);
                return searchMatch && authorMatch && categoryMatch;
            });
        }

        function sortIcons(sortOption) {
            currentSortOption = sortOption;
            filterIcons(currentSearchTerm); 
        }

        function sortIconsInternal(icons, sortOption) {
            switch (sortOption) {
                case 'a-z': return icons.sort((a, b) => formatIconName(a.name).localeCompare(formatIconName(b.name)));
                case 'z-a': return icons.sort((a, b) => formatIconName(b.name).localeCompare(formatIconName(a.name)));
                case 'date-newest': return icons.sort((a, b) => new Date(b.date) - new Date(a.date));
                case 'date-oldest': return icons.sort((a, b) => new Date(a.date) - new Date(b.date));
                default:
                    if (currentSearchTerm.trim()) {
                        return icons.sort((a, b) =>
                            (searchScoreCache.get(b) || 0) - (searchScoreCache.get(a) || 0) ||
                            new Date(b.date) - new Date(a.date)
                        );
                    }
                    return icons;
            }
        }

        document.getElementById('search-bar').addEventListener(
            'input', debounce((e) => { filterIcons(e.target.value); }, 300)
        );

        function formatIconCount(count) {
            return count >= 1000 ? `${(count / 1000).toFixed(1)}K` : `${count}`;
        }

        /* --- REUSABLE MAIN ICON GENERATOR --- */
        function createIconElement(icon, showAvatar = true) {
            const iconItem = document.createElement('div');
            iconItem.classList.add('icon-item');
            
            const authorName = icon.author || 'Community';
            const authorLink = icon.author_link || icon.author || 'https://github.com/icon11-community';
            const authorProfile = icon.author_profile || 'https://raw.githubusercontent.com/icon11-community/Folder-Ico/main/ico/folder11.ico';
            const formattedName = formatIconName(icon.name);

            const historyData = getIconHistory(icon.name);
            let historyHtml = '';
            
            if (historyData.length > 0) {
                historyHtml = `
                <div class="details-subcontainer">
                    <span class="details-text">History:</span>
                    <span class="details-value">
                        <a href="#" class="author-link history-trigger-link" onclick="event.stopPropagation()">${historyData.length} older version(s)</a>
                    </span>
                </div>`;
            } else {
                historyHtml = `
                <div class="details-subcontainer">
                    <span class="details-text">History:</span>
                    <span class="details-value" style="color: var(--secondary-text-color); font-weight: 400;">No history</span>
                </div>`;
            }

            let avatarHtml = '';
            let avatarStackAuthors = [];
            if (showAvatar) {
                avatarStackAuthors = getUniqueAuthorTimeline(icon, historyData);
                avatarHtml = buildAuthorAvatarStackHTML(avatarStackAuthors).html;
            }

            iconItem.innerHTML = `
                ${avatarHtml}
                <button class="open-btn" title="Open icon in new tab" aria-label="Open icon in new tab">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="currentColor"><g stroke-width="0"></g><g stroke-linecap="round" stroke-linejoin="round"></g><path d="M10.0002 5H8.2002C7.08009 5 6.51962 5 6.0918 5.21799C5.71547 5.40973 5.40973 5.71547 5.21799 6.0918C5 6.51962 5 7.08009 5 8.2002V15.8002C5 16.9203 5 17.4801 5.21799 17.9079C5.40973 18.2842 5.71547 18.5905 6.0918 18.7822C6.5192 19 7.07899 19 8.19691 19H15.8031C16.921 19 17.48 19 17.9074 18.7822C18.2837 18.5905 18.5905 18.2839 18.7822 17.9076C19 17.4802 19 16.921 19 15.8031V14M20 9V4M20 4H15M20 4L13 11" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>
                </button>
                <button class="download-btn" title="Download icon" aria-label="Download icon">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><g stroke-width="0"></g><g stroke-linecap="round" stroke-linejoin="round"></g><path d="M6 21H18M12 3V17M12 17L17 12M12 17L7 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>
                </button>
                <div class="icon-image-container">
                    <canvas width="96" height="96"></canvas>
                    ${icon.small_svg_url && icon.small_svg_url !== "" ? `<canvas width="44" height="44" class="small-image"></canvas>` : ''}
                </div>
                <p class="icon-name" title="${formattedName}">${formattedName}</p>
                <div class="details">
                    <div class="details-subcontainer">
                        <span class="details-text">Size:</span>
                        <span class="details-value">${(parseInt(icon.size) / (1024 * 1024)).toFixed(2)} MB</span>
                    </div>
                    <div class="details-subcontainer">
                        <span class="details-text">Date:</span>
                        <span class="details-value">${new Date(icon.date).toLocaleDateString()}</span>
                    </div>
                    <div class="details-subcontainer">
                        <span class="details-text">Author:</span>
                        <span class="details-value">
                            <a href="${authorLink}" target="_blank" class="author-link" onclick="event.stopPropagation()">${authorName}</a>
                        </span>
                    </div>
                    ${historyHtml}
                </div>
            `;

            const mainCanvas = iconItem.querySelector('canvas');
            const mainCtx = mainCanvas.getContext('2d');
            const mainImg = new Image();
            mainImg.crossOrigin = "Anonymous"; 
            mainImg.onload = () => { mainCtx.drawImage(mainImg, 0, 0, 96, 96); };
            mainImg.src = icon.url_icon;

            if (icon.small_svg_url) {
                const smallCanvas = iconItem.querySelector('.small-image');
                const smallCtx = smallCanvas.getContext('2d');
                const smallImg = new Image();
                smallImg.crossOrigin = "Anonymous";
                smallImg.onload = () => { smallCtx.drawImage(smallImg, 0, 0, 44, 44); };
                smallImg.src = icon.small_svg_url;
            }

            if (showAvatar) {
                iconItem.querySelectorAll('.author-avatar-stack .author-avatar-link').forEach((avatarBtn) => {
                    avatarBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const index = Number(avatarBtn.dataset.authorStackIndex || 0);
                        const selectedAuthor = avatarStackAuthors[index] || { name: authorName, link: authorLink, profile: authorProfile };
                        openAuthorDialog(selectedAuthor.name, selectedAuthor.link, selectedAuthor.profile);
                    });
                });
            }

            const historyLinkBtn = iconItem.querySelector('.history-trigger-link');
            if(historyLinkBtn) {
                historyLinkBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openHistoryDialog(icon.name, historyData);
                });
            }

            const dlBtn = iconItem.querySelector('.download-btn');
            if (dlBtn) {
                dlBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (dlBtn.disabled) return;
                    dlBtn.disabled = true;
                    dlBtn.classList.add('disabled');
                    const originalHTML = dlBtn.innerHTML;
                    const success = await downloadIcon(icon.url_icon, icon.name);
                    if (success) {
                        dlBtn.classList.add('downloaded');
                        dlBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="currentColor"><path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
                        setTimeout(() => {
                            dlBtn.classList.remove('downloaded');
                            dlBtn.innerHTML = originalHTML;
                            dlBtn.disabled = false;
                            dlBtn.classList.remove('disabled');
                        }, 2000);
                    } else {
                        setTimeout(() => { dlBtn.disabled = false; dlBtn.classList.remove('disabled'); }, 1200);
                    }
                });
            }

            const openBtn = iconItem.querySelector('.open-btn');
            if (openBtn) {
                openBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openIcon(icon.url_icon);
                });
            }

            iconItem.addEventListener('click', () => showDetails(iconItem));

            return iconItem;
        }

        function displayIcons(filteredIcons = iconsCache.filter(i => !i.is_history), replaceContent = false) {
            const container = document.getElementById('icons-container');
            if (replaceContent) container.innerHTML = '';
            
            displaySkeletons(6, container);
            const start = currentPage * iconsPerPage;
            const end = start + iconsPerPage;
            const iconsToShow = filteredIcons.slice(start, end);
            
            setTimeout(() => {
                iconsToShow.forEach(icon => {
                    container.appendChild(createIconElement(icon, true));
                });
                clearSkeletons(container);
            }, 500);
        }

        function showDetails(iconItem) {
            if (currentExpandedCard === iconItem) {
                iconItem.classList.remove('selected');
                currentExpandedCard = null;
                return;
            }

            if (currentExpandedCard) {
                currentExpandedCard.classList.remove('selected');
            }

            iconItem.classList.add('selected');
            currentExpandedCard = iconItem;
        }

        function displaySkeletons(count, container) {
            for (let i = 0; i < count; i++) {
                const skeletonItem = document.createElement('div');
                skeletonItem.classList.add('skeleton-item');
                skeletonItem.innerHTML = `
                    <div class="skeleton skeleton-image"></div>
                    <div class="skeleton skeleton-text"></div>
                    <div class="skeleton skeleton-size"></div>
                `;
                container.appendChild(skeletonItem);
            }
        }

        function clearSkeletons(container) {
            const skeletons = container.querySelectorAll('.skeleton-item');
            skeletons.forEach(skeleton => skeleton.remove());
        }

        function formatIconName(name) {
            return name.replace(/_/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
        }

        function openIcon(url) { window.open(url, '_blank'); }

        function getExtensionFromUrl(url) {
            try { return new URL(url).pathname.match(/\.[a-zA-Z0-9]+$/)?.[0] || ''; } 
            catch (e) { return ''; }
        }

        async function downloadIcon(url, name) {
            try {
                const response = await fetch(url, { mode: 'cors' });
                if (!response.ok) throw new Error('Network response was not ok');
                const blob = await response.blob();
                const ext = getExtensionFromUrl(url) || '';
                const filename = `${name}${ext}`;
                const blobUrl = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = blobUrl;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(blobUrl);
                return true;
            } catch (error) {
                console.error('Download failed, opening in new tab instead:', error);
                try { window.open(url, '_blank'); } catch (e) { console.error('Fallback open failed', e); }
                return false;
            }
        }

        window.addEventListener('scroll', () => {
            const { scrollTop, scrollHeight, clientHeight } = document.documentElement;
            if (scrollTop + clientHeight >= scrollHeight - 48) {
                let filteredIcons = getFilteredIcons();
                filteredIcons = sortIconsInternal(filteredIcons, currentSortOption);
                if ((currentPage + 1) * iconsPerPage < filteredIcons.length) {
                    currentPage++;
                    displayIcons(filteredIcons);
                }
            }
        });

        function updatePageTitleAndMeta(totalIcons) {
            const searchBar = document.getElementById('search-bar');
            searchBar.placeholder = `Search ${formatIconCount(totalIcons)} icons...`;
            document.title = `Over ${formatIconCount(totalIcons)} icons Folder11 for Windows`;
        }

        fetchIcons();
