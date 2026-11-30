// Датасет курсовой «СППР IT-отдела»: сотрудники, проекты, задачи, правила.
// Данные вымышленные, задачи сгруппированы вокруг даты оценки 01.12.2026
// (см. REFERENCE_DATE в engine.ts), чтобы набор срочности был стабильным.

export type Priority = 'low' | 'medium' | 'high' | 'critical';
export type TaskStatus = 'todo' | 'in_progress' | 'done';

export interface Employee {
    id: number;
    name: string;
    role: string;
    skills: string[];
    workload: number;       // 0–100 %
    performance: number;    // 1.0–5.0
    isActive: boolean;
    currentProjectId: number | null;
    email: string;
    phone: string;
}

export interface Project {
    id: number;
    name: string;
    description: string;
    requiredSkills: string[];
    teamIds: number[];
    deadline: string; // ISO
}

export interface Task {
    id: number;
    title: string;
    projectId: number | null;
    requiredSkills: string[];
    priority: Priority;
    status: TaskStatus;
    deadline: string; // ISO
    estimatedHours: number;
    dependencies: number[]; // id связанных задач
}

export interface Rule {
    id: number;
    name: string;
    if: string[];       // факты-условия
    then: string;       // выводимый факт
    weight: number;     // вес значимости правила
    explanation: string;
}

export interface KnowledgeBase {
    employees: Employee[];
    projects: Project[];
    tasks: Task[];
    rules: Rule[];
}

// Категории навыков для правил выбора профиля исполнителя
export const SKILL_CATEGORIES: Record<string, string[]> = {
    backend: ['Python', 'Django', 'FastAPI', 'Node.js', 'PostgreSQL', 'SQL'],
    frontend: ['JavaScript', 'TypeScript', 'React', 'Vue', 'CSS'],
    devops: ['Docker', 'Kubernetes', 'CI/CD', 'Linux', 'Ansible'],
    mobile: ['Kotlin', 'Swift', 'Flutter'],
    qa: ['Тестирование', 'Selenium', 'Postman'],
};

export const KNOWLEDGE_BASE: KnowledgeBase = {
    employees: [
        {
            id: 1, name: 'Анна Соколова', role: 'Senior Backend-разработчик',
            skills: ['Python', 'Django', 'FastAPI', 'PostgreSQL'],
            workload: 85, performance: 4.8, isActive: true,
            currentProjectId: 1, email: 'a.sokolova@itdept.ru', phone: '+7 900 111-22-33',
        },
        {
            id: 2, name: 'Дмитрий Орлов', role: 'DevOps-инженер',
            skills: ['Docker', 'Kubernetes', 'CI/CD', 'Linux'],
            workload: 70, performance: 4.5, isActive: true,
            currentProjectId: 2, email: 'd.orlov@itdept.ru', phone: '+7 900 222-33-44',
        },
        {
            id: 3, name: 'Мария Волкова', role: 'Frontend-разработчик',
            skills: ['JavaScript', 'TypeScript', 'React', 'CSS'],
            workload: 55, performance: 4.2, isActive: true,
            currentProjectId: 1, email: 'm.volkova@itdept.ru', phone: '+7 900 333-44-55',
        },
        {
            id: 4, name: 'Иван Петров', role: 'Backend-разработчик',
            skills: ['Python', 'Node.js', 'PostgreSQL', 'SQL'],
            workload: 40, performance: 3.8, isActive: true,
            currentProjectId: null, email: 'i.petrov@itdept.ru', phone: '+7 900 444-55-66',
        },
        {
            id: 5, name: 'Ольга Смирнова', role: 'QA-инженер',
            skills: ['Тестирование', 'Selenium', 'Postman'],
            workload: 60, performance: 4.0, isActive: true,
            currentProjectId: 3, email: 'o.smirnova@itdept.ru', phone: '+7 900 555-66-77',
        },
        {
            id: 6, name: 'Сергей Козлов', role: 'Mobile-разработчик',
            skills: ['Kotlin', 'Flutter'],
            workload: 75, performance: 4.4, isActive: true,
            currentProjectId: 2, email: 's.kozlov@itdept.ru', phone: '+7 900 666-77-88',
        },
        {
            id: 7, name: 'Екатерина Лебедева', role: 'Junior Frontend-разработчик',
            skills: ['JavaScript', 'React', 'CSS'],
            workload: 25, performance: 3.2, isActive: true,
            currentProjectId: null, email: 'e.lebedeva@itdept.ru', phone: '+7 900 777-88-99',
        },
        {
            id: 8, name: 'Павел Морозов', role: 'Системный администратор',
            skills: ['Linux', 'Ansible', 'Сети'],
            workload: 90, performance: 3.6, isActive: true,
            currentProjectId: 3, email: 'p.morozov@itdept.ru', phone: '+7 900 888-99-00',
        },
        {
            id: 9, name: 'Наталья Белова', role: 'Аналитик данных',
            skills: ['SQL', 'Python', 'BI'],
            workload: 30, performance: 4.1, isActive: false, // в отпуске / неактивна
            currentProjectId: null, email: 'n.belova@itdept.ru', phone: '+7 900 999-00-11',
        },
    ],
    projects: [
        {
            id: 1, name: 'Онлайн-банк «Финплат»',
            description: 'Развитие ядра интернет-банкинга: платежи, отчётность, мониторинг.',
            requiredSkills: ['Python', 'FastAPI', 'PostgreSQL', 'TypeScript', 'React'],
            teamIds: [1, 3], deadline: '2027-03-01',
        },
        {
            id: 2, name: 'Приложение доставки «Быстро»',
            description: 'Мобильное приложение курьерской службы и его инфраструктура.',
            requiredSkills: ['Kotlin', 'Flutter', 'CI/CD', 'PostgreSQL'],
            teamIds: [2, 6], deadline: '2027-01-20',
        },
        {
            id: 3, name: 'CRM для клиник «Здоровье»',
            description: 'Внутренняя CRM медицинской сети: записи, отчёты, администрирование.',
            requiredSkills: ['Python', 'Django', 'Тестирование', 'Selenium', 'Linux'],
            teamIds: [5, 8], deadline: '2027-02-15',
        },
        {
            id: 4, name: 'Корпоративный портал «Хаб»',
            description: 'Новый корпоративный портал компании (проект ещё без команды).',
            requiredSkills: ['React', 'TypeScript', 'Docker'],
            teamIds: [], deadline: '2027-04-01',
        },
    ],
    tasks: [
        {
            id: 1, title: 'Настройка CI/CD для релизов банка', projectId: 1,
            requiredSkills: ['CI/CD', 'Docker'],
            priority: 'critical', status: 'todo', deadline: '2026-12-03',
            estimatedHours: 60, dependencies: [],
        },
        {
            id: 2, title: 'Исправить ошибку списания в оплате', projectId: 1,
            requiredSkills: ['Python', 'FastAPI'],
            priority: 'critical', status: 'in_progress', deadline: '2026-11-28',
            estimatedHours: 30, dependencies: [],
        },
        {
            id: 3, title: 'Вёрстка лендинга промо-акции', projectId: 4,
            requiredSkills: ['React', 'CSS'],
            priority: 'low', status: 'todo', deadline: '2027-01-15',
            estimatedHours: 24, dependencies: [],
        },
        {
            id: 4, title: 'Интеграция push-уведомлений', projectId: 2,
            requiredSkills: ['Kotlin', 'Flutter'],
            priority: 'high', status: 'todo', deadline: '2026-12-06',
            estimatedHours: 40, dependencies: [5],
        },
        {
            id: 5, title: 'Миграция базы данных доставки', projectId: 2,
            requiredSkills: ['PostgreSQL', 'Linux'],
            priority: 'high', status: 'todo', deadline: '2026-12-05',
            estimatedHours: 55, dependencies: [],
        },
        {
            id: 6, title: 'Автотесты регресса CRM', projectId: 3,
            requiredSkills: ['Тестирование', 'Selenium'],
            priority: 'medium', status: 'todo', deadline: '2026-12-20',
            estimatedHours: 45, dependencies: [],
        },
        {
            id: 7, title: 'Оптимизация отчётов CRM', projectId: 3,
            requiredSkills: ['PostgreSQL', 'SQL'],
            priority: 'medium', status: 'todo', deadline: '2026-12-18',
            estimatedHours: 35, dependencies: [],
        },
        {
            id: 8, title: 'Обновить мониторинг серверов', projectId: 3,
            requiredSkills: ['Linux', 'Ansible'],
            priority: 'high', status: 'todo', deadline: '2026-12-04',
            estimatedHours: 20, dependencies: [],
        },
        {
            id: 9, title: 'Рефакторинг модуля корзины портала', projectId: 4,
            requiredSkills: ['TypeScript', 'React'],
            priority: 'low', status: 'todo', deadline: '2027-01-10',
            estimatedHours: 50, dependencies: [],
        },
        {
            id: 10, title: 'Настройка резервного копирования', projectId: 1,
            requiredSkills: ['Linux', 'Docker'],
            priority: 'critical', status: 'todo', deadline: '2026-12-02',
            estimatedHours: 26, dependencies: [],
        },
        {
            id: 11, title: 'Нагрузочное тестирование API банка', projectId: 1,
            requiredSkills: ['Тестирование', 'Postman'],
            priority: 'medium', status: 'todo', deadline: '2026-12-12',
            estimatedHours: 32, dependencies: [2],
        },
        {
            id: 12, title: 'Экран истории заказов (доставка)', projectId: 2,
            requiredSkills: ['Flutter', 'Swift'],
            priority: 'medium', status: 'todo', deadline: '2026-12-25',
            estimatedHours: 44, dependencies: [],
        },
    ],
    rules: [
        {
            id: 1, name: 'Критическая задача с горящим дедлайном',
            if: ['приоритет_критический', 'дедлайн_критический'],
            then: 'назначить_на_наименее_загруженного', weight: 2.5,
            explanation: 'Критические задачи с дедлайном до 3 дней назначаются на наименее загруженных сотрудников, чтобы минимизировать время старта работ.',
        },
        {
            id: 2, name: 'Backend-задача',
            if: ['задача_backend'],
            then: 'искать_backend_разработчика', weight: 2.5,
            explanation: 'Задача требует backend-навыков: Python, FastAPI/Node.js, PostgreSQL.',
        },
        {
            id: 3, name: 'Frontend-задача',
            if: ['задача_frontend'],
            then: 'искать_frontend_разработчика', weight: 2.5,
            explanation: 'Задача требует frontend-навыков: JavaScript/TypeScript, React, CSS.',
        },
        {
            id: 4, name: 'Инфраструктурная задача',
            if: ['задача_devops'],
            then: 'искать_devops_инженера', weight: 2.2,
            explanation: 'Задача инфраструктурного профиля: Docker, Kubernetes, CI/CD, Linux.',
        },
        {
            id: 5, name: 'Мобильная задача',
            if: ['задача_mobile'],
            then: 'искать_mobile_разработчика', weight: 2.2,
            explanation: 'Задача требует мобильной разработки: Kotlin, Flutter, Swift.',
        },
        {
            id: 6, name: 'Задача тестирования',
            if: ['задача_qa'],
            then: 'искать_qa_инженера', weight: 2.0,
            explanation: 'Задача профиля QA: тестирование, автотесты, нагрузочные прогоны.',
        },
        {
            id: 7, name: 'Задача внутри проекта',
            if: ['задача_в_проекте', 'есть_команда_проекта'],
            then: 'предпочесть_команду_проекта', weight: 1.5,
            explanation: 'Сотрудники, уже работающие над проектом, знают его контекст: им даётся бонус +15 баллов к оценке.',
        },
        {
            id: 8, name: 'Сложная задача',
            if: ['задача_сложная'],
            then: 'требуется_опытный_исполнитель', weight: 1.8,
            explanation: 'Оценка сложности 7 и выше из 10: при выборе повышается роль личной производительности.',
        },
        {
            id: 9, name: 'Много внешних зависимостей',
            if: ['много_зависимостей'],
            then: 'требуется_координация', weight: 1.0,
            explanation: 'У задачи две и более зависимости: рекомендуется координация через руководителя проекта.',
        },
        {
            id: 10, name: 'Просроченный дедлайн',
            if: ['дедлайн_просрочен'],
            then: 'эскалировать_руководителю', weight: 2.0,
            explanation: 'Дедлайн задачи просрочен: требуется немедленное вмешательство руководителя и пересмотр приоритетов.',
        },
        {
            id: 11, name: 'Несрочная задача — кандидат на обучение',
            if: ['приоритет_низкий', 'дедлайн_низкий'],
            then: 'подходит_кандидат_на_обучение', weight: 1.2,
            explanation: 'Несрочная задача: допускается исполнитель с частичным совпадением навыков (порог снижен до 25%) — возможность развития сотрудника.',
        },
        {
            id: 14, name: 'Опытный исполнитель для сложной задачи',
            if: ['задача_сложная', 'требуется_опытный_исполнитель'],
            then: 'ограничить_кандидатур_тремя', weight: 1.4,
            explanation: 'Сложная задача требует опытного исполнителя: число рекомендаций ограничивается тремя.',
        },
        {
            id: 12, name: 'Подходящие кандидаты не найдены',
            if: ['кандидаты_не_найдены'],
            then: 'пересмотреть_требования', weight: 1.5,
            explanation: 'Кандидатов выше порога нет: следует пересмотреть требования, снизить порог или привлечь внешних специалистов.',
        },
    ],
};
