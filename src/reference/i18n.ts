import type { AkariLocaleBundle } from '../core'

export interface ReferenceMessages extends Record<string, string> {
  // AliasBar
  aliasLabel: string

  // InlineTagList
  emptyList: string

  // EntityMeta
  entityMetaAriaLabel: string

  // CommandSpec
  usageLabel: string
  paramRequired: string
  paramOptional: string
  optionRequired: string
  optionOptional: string
  syntaxRequiredAndOptional: string
  syntaxRequiredOnly: string
  ariaParamWithDesc: string
  ariaParamWithoutDesc: string

  // CliOptionsTable
  cliArgumentsLabel: string
  cliOptionColumn: string
  cliValueColumn: string
  cliDefaultColumn: string
  cliDescriptionColumn: string
  cliFlagLabel: string
  cliMissingCommand: string
  cliRequiredTag: string

  // ConfigSchemaTable
  schemaFieldColumn: string
  schemaTypeColumn: string
  schemaDefaultColumn: string
  schemaDescriptionColumn: string
  schemaRequiredTag: string
  schemaSecretTag: string
  schemaSecretBadge: string
  schemaLocationLabel: string
  schemaLocationFile: string
  schemaMissing: string
  schemaEmpty: string
  placeholder: string
  boolTrue: string
  boolFalse: string

  // CapabilityMatrix
  capabilityColumn: string
  statusColumn: string
  targetColumn: string
  supportedLabel: string
  capabilityMissing: string

  // ApiCatalog
  apiEmpty: string
  apiDefaultPrefix: string
  apiKindClass: string
  apiKindFunction: string
  apiKindInterface: string
  apiKindType: string
  apiKindConstant: string
  apiKindEndpoint: string
  apiMemberMethod: string
  apiMemberProperty: string
  apiNameColumn: string
  apiKindColumn: string
  apiSignatureColumn: string
  apiDescriptionColumn: string
  apiMethodsCount: string

  // DependencyList
  dependenciesTitle: string
  expandLabel: string
  collapseLabel: string
  emptyDependencies: string
}

export const REFERENCE_LOCALES: AkariLocaleBundle<ReferenceMessages> = {
  en: {
    aliasLabel: 'Aliases:',
    emptyList: 'None specified',
    entityMetaAriaLabel: 'Item metadata',
    usageLabel: 'Usage:',
    paramRequired: 'Required',
    paramOptional: 'Optional',
    optionRequired: 'Required option',
    optionOptional: 'Optional option',
    syntaxRequiredAndOptional:
      'Angle brackets denote required arguments; square brackets denote optional arguments.',
    syntaxRequiredOnly: 'Angle brackets denote required arguments.',
    ariaParamWithDesc: '{name}: {description}, {meta}',
    ariaParamWithoutDesc: '{name}: {meta}',
    cliArgumentsLabel: 'Arguments:',
    cliOptionColumn: 'Option',
    cliValueColumn: 'Value',
    cliDefaultColumn: 'Default',
    cliDescriptionColumn: 'Description',
    cliFlagLabel: 'Flag',
    cliMissingCommand: 'No reference data found for command "{command}".',
    cliRequiredTag: 'Required',
    schemaFieldColumn: 'Field',
    schemaTypeColumn: 'Type',
    schemaDefaultColumn: 'Default',
    schemaDescriptionColumn: 'Description',
    schemaRequiredTag: 'Required',
    schemaSecretTag: 'Secret',
    schemaSecretBadge: 'Sensitive',
    schemaLocationLabel: 'Location',
    schemaLocationFile: 'Defined in `{file}`.',
    schemaMissing: 'No schema found for "{schema}".',
    schemaEmpty: 'This schema defines no fields.',
    placeholder: '—',
    boolTrue: 'true',
    boolFalse: 'false',
    capabilityColumn: 'Capability',
    statusColumn: 'Status',
    targetColumn: 'Target',
    supportedLabel: 'Supported',
    capabilityMissing: 'No capability data found.',
    apiEmpty: 'No API reference entries available.',
    apiDefaultPrefix: 'default {value}',
    apiKindClass: 'Class',
    apiKindFunction: 'Function',
    apiKindInterface: 'Interface',
    apiKindType: 'Type',
    apiKindConstant: 'Constant',
    apiKindEndpoint: 'Endpoint',
    apiMemberMethod: 'Method',
    apiMemberProperty: 'Property',
    apiNameColumn: 'Symbol',
    apiKindColumn: 'Kind',
    apiSignatureColumn: 'Signature',
    apiDescriptionColumn: 'Description',
    apiMethodsCount: '{count} members',
    dependenciesTitle: 'Dependencies',
    expandLabel: 'Expand',
    collapseLabel: 'Collapse',
    emptyDependencies: 'No dependencies declared.',
  },
  zh: {
    aliasLabel: '别名：',
    emptyList: '未指定',
    entityMetaAriaLabel: '属性信息',
    usageLabel: '用法：',
    paramRequired: '必填',
    paramOptional: '可选',
    optionRequired: '必填选项',
    optionOptional: '可选选项',
    syntaxRequiredAndOptional: '尖括号表示必填参数，方括号表示可选参数。',
    syntaxRequiredOnly: '尖括号表示必填参数。',
    ariaParamWithDesc: '{name}：{description}，{meta}',
    ariaParamWithoutDesc: '{name}：{meta}',
    cliArgumentsLabel: '参数：',
    cliOptionColumn: '选项',
    cliValueColumn: '取值',
    cliDefaultColumn: '默认值',
    cliDescriptionColumn: '说明',
    cliFlagLabel: '开关',
    cliMissingCommand: '未找到命令“{command}”的参考数据。',
    cliRequiredTag: '必填',
    schemaFieldColumn: '字段',
    schemaTypeColumn: '类型',
    schemaDefaultColumn: '默认值',
    schemaDescriptionColumn: '说明',
    schemaRequiredTag: '必填',
    schemaSecretTag: '敏感',
    schemaSecretBadge: '敏感',
    schemaLocationLabel: '文件位置',
    schemaLocationFile: '定义位置：`{file}`。',
    schemaMissing: '未找到配置结构“{schema}”。',
    schemaEmpty: '该结构没有定义字段。',
    placeholder: '—',
    boolTrue: 'true',
    boolFalse: 'false',
    capabilityColumn: '能力',
    statusColumn: '状态',
    targetColumn: '目标',
    supportedLabel: '支持',
    capabilityMissing: '未找到能力矩阵数据。',
    apiEmpty: '当前没有可用的 API 目录。',
    apiDefaultPrefix: '默认 {value}',
    apiKindClass: '类',
    apiKindFunction: '函数',
    apiKindInterface: '接口',
    apiKindType: '类型',
    apiKindConstant: '常量',
    apiKindEndpoint: '接口端点',
    apiMemberMethod: '方法',
    apiMemberProperty: '属性',
    apiNameColumn: '符号',
    apiKindColumn: '类别',
    apiSignatureColumn: '签名',
    apiDescriptionColumn: '说明',
    apiMethodsCount: '{count} 项成员',
    dependenciesTitle: '运行依赖',
    expandLabel: '展开',
    collapseLabel: '收起',
    emptyDependencies: '未声明依赖。',
  },
  ja: {
    aliasLabel: 'エイリアス：',
    emptyList: '未指定',
    entityMetaAriaLabel: 'メタデータ',
    usageLabel: '書式：',
    paramRequired: '必須',
    paramOptional: '任意',
    optionRequired: '必須オプション',
    optionOptional: '任意オプション',
    syntaxRequiredAndOptional: '山括弧は必須引数、角括弧は任意引数を示します。',
    syntaxRequiredOnly: '山括弧は必須引数を示します。',
    ariaParamWithDesc: '{name}：{description}、{meta}',
    ariaParamWithoutDesc: '{name}：{meta}',
    cliArgumentsLabel: '引数：',
    cliOptionColumn: 'オプション',
    cliValueColumn: '値',
    cliDefaultColumn: '既定値',
    cliDescriptionColumn: '説明',
    cliFlagLabel: 'フラグ',
    cliMissingCommand: 'コマンド「{command}」のリファレンスデータが見つかりません。',
    cliRequiredTag: '必須',
    schemaFieldColumn: 'フィールド',
    schemaTypeColumn: '型',
    schemaDefaultColumn: '既定値',
    schemaDescriptionColumn: '説明',
    schemaRequiredTag: '必須',
    schemaSecretTag: '機密',
    schemaSecretBadge: '機密',
    schemaLocationLabel: '定義場所',
    schemaLocationFile: '`{file}` で定義されています。',
    schemaMissing: 'スキーマ「{schema}」が見つかりません。',
    schemaEmpty: 'このスキーマにフィールドはありません。',
    placeholder: '—',
    boolTrue: 'true',
    boolFalse: 'false',
    capabilityColumn: '機能',
    statusColumn: '状態',
    targetColumn: '対象',
    supportedLabel: '対応',
    capabilityMissing: '機能データが見つかりません。',
    apiEmpty: '利用可能な API リファレンスはありません。',
    apiDefaultPrefix: '既定値 {value}',
    apiKindClass: 'クラス',
    apiKindFunction: '関数',
    apiKindInterface: 'インターフェース',
    apiKindType: '型',
    apiKindConstant: '定数',
    apiKindEndpoint: 'エンドポイント',
    apiMemberMethod: 'メソッド',
    apiMemberProperty: 'プロパティ',
    apiNameColumn: 'シンボル',
    apiKindColumn: '種別',
    apiSignatureColumn: 'シグネチャ',
    apiDescriptionColumn: '説明',
    apiMethodsCount: '{count} 件のメンバー',
    dependenciesTitle: '依存関係',
    expandLabel: '展開',
    collapseLabel: '折りたたむ',
    emptyDependencies: '依存関係は宣言されていません。',
  },
  ko: {
    aliasLabel: '별칭:',
    emptyList: '지정되지 않음',
    entityMetaAriaLabel: '메타데이터',
    usageLabel: '사용법:',
    paramRequired: '필수',
    paramOptional: '선택',
    optionRequired: '필수 옵션',
    optionOptional: '선택 옵션',
    syntaxRequiredAndOptional: '꺾쇠 괄호는 필수 인자, 대괄호는 선택 인자를 나타냅니다.',
    syntaxRequiredOnly: '꺾쇠 괄호는 필수 인자를 나타냅니다.',
    ariaParamWithDesc: '{name}: {description}, {meta}',
    ariaParamWithoutDesc: '{name}: {meta}',
    cliArgumentsLabel: '인자:',
    cliOptionColumn: '옵션',
    cliValueColumn: '값',
    cliDefaultColumn: '기본값',
    cliDescriptionColumn: '설명',
    cliFlagLabel: '플래그',
    cliMissingCommand: '"{command}" 명령의 참조 데이터를 찾을 수 없습니다.',
    cliRequiredTag: '필수',
    schemaFieldColumn: '필드',
    schemaTypeColumn: '타입',
    schemaDefaultColumn: '기본값',
    schemaDescriptionColumn: '설명',
    schemaRequiredTag: '필수',
    schemaSecretTag: '민감',
    schemaSecretBadge: '민감',
    schemaLocationLabel: '위치',
    schemaLocationFile: '`{file}`에 정의되어 있습니다.',
    schemaMissing: '"{schema}" 스키마를 찾을 수 없습니다.',
    schemaEmpty: '이 스키마에는 필드가 없습니다.',
    placeholder: '—',
    boolTrue: 'true',
    boolFalse: 'false',
    capabilityColumn: '기능',
    statusColumn: '상태',
    targetColumn: '대상',
    supportedLabel: '지원',
    capabilityMissing: '기능 데이터를 찾을 수 없습니다.',
    apiEmpty: '사용 가능한 API 참조가 없습니다.',
    apiDefaultPrefix: '기본값 {value}',
    apiKindClass: '클래스',
    apiKindFunction: '함수',
    apiKindInterface: '인터페이스',
    apiKindType: '타입',
    apiKindConstant: '상수',
    apiKindEndpoint: '엔드포인트',
    apiMemberMethod: '메서드',
    apiMemberProperty: '속성',
    apiNameColumn: '심볼',
    apiKindColumn: '종류',
    apiSignatureColumn: '시그니처',
    apiDescriptionColumn: '설명',
    apiMethodsCount: '멤버 {count}개',
    dependenciesTitle: '의존성',
    expandLabel: '펼치기',
    collapseLabel: '접기',
    emptyDependencies: '선언된 의존성이 없습니다.',
  },
  fr: {
    aliasLabel: 'Alias :',
    emptyList: 'Non spécifié',
    entityMetaAriaLabel: 'Métadonnées',
    usageLabel: 'Syntaxe :',
    paramRequired: 'Requis',
    paramOptional: 'Optionnel',
    optionRequired: 'Option requise',
    optionOptional: 'Option facultative',
    syntaxRequiredAndOptional:
      'Les chevrons indiquent les arguments requis ; les crochets indiquent les arguments optionnels.',
    syntaxRequiredOnly: 'Les chevrons indiquent les arguments requis.',
    ariaParamWithDesc: '{name} : {description}, {meta}',
    ariaParamWithoutDesc: '{name} : {meta}',
    cliArgumentsLabel: 'Arguments :',
    cliOptionColumn: 'Option',
    cliValueColumn: 'Valeur',
    cliDefaultColumn: 'Défaut',
    cliDescriptionColumn: 'Description',
    cliFlagLabel: 'Drapeau',
    cliMissingCommand: 'Aucune donnée de référence trouvée pour la commande « {command} ».',
    cliRequiredTag: 'Requis',
    schemaFieldColumn: 'Champ',
    schemaTypeColumn: 'Type',
    schemaDefaultColumn: 'Défaut',
    schemaDescriptionColumn: 'Description',
    schemaRequiredTag: 'Requis',
    schemaSecretTag: 'Secret',
    schemaSecretBadge: 'Sensible',
    schemaLocationLabel: 'Emplacement',
    schemaLocationFile: 'Défini dans `{file}`.',
    schemaMissing: 'Aucun schéma trouvé pour « {schema} ».',
    schemaEmpty: 'Ce schéma ne définit aucun champ.',
    placeholder: '—',
    boolTrue: 'true',
    boolFalse: 'false',
    capabilityColumn: 'Capacité',
    statusColumn: 'Statut',
    targetColumn: 'Cible',
    supportedLabel: 'Pris en charge',
    capabilityMissing: 'Aucune donnée de capacité trouvée.',
    apiEmpty: "Aucune entrée de référence d'API disponible.",
    apiDefaultPrefix: 'défaut {value}',
    apiKindClass: 'Classe',
    apiKindFunction: 'Fonction',
    apiKindInterface: 'Interface',
    apiKindType: 'Type',
    apiKindConstant: 'Constante',
    apiKindEndpoint: 'Point de terminaison',
    apiMemberMethod: 'Méthode',
    apiMemberProperty: 'Propriété',
    apiNameColumn: 'Symbole',
    apiKindColumn: 'Genre',
    apiSignatureColumn: 'Signature',
    apiDescriptionColumn: 'Description',
    apiMethodsCount: '{count} membres',
    dependenciesTitle: 'Dépendances',
    expandLabel: 'Développer',
    collapseLabel: 'Réduire',
    emptyDependencies: 'Aucune dépendance déclarée.',
  },
  ar: {
    aliasLabel: 'الأسماء المستعارة:',
    emptyList: 'غير محدد',
    entityMetaAriaLabel: 'بيانات العنصر',
    usageLabel: 'الاستخدام:',
    paramRequired: 'مطلوب',
    paramOptional: 'اختياري',
    optionRequired: 'خيار مطلوب',
    optionOptional: 'خيار اختياري',
    syntaxRequiredAndOptional:
      'تشير الأقواس الزاوية إلى الوسائط المطلوبة، وتشير الأقواس المربعة إلى الوسائط الاختيارية.',
    syntaxRequiredOnly: 'تشير الأقواس الزاوية إلى الوسائط المطلوبة.',
    ariaParamWithDesc: '{name}: {description}، {meta}',
    ariaParamWithoutDesc: '{name}: {meta}',
    cliArgumentsLabel: 'الوسائط:',
    cliOptionColumn: 'الخيار',
    cliValueColumn: 'القيمة',
    cliDefaultColumn: 'الافتراضي',
    cliDescriptionColumn: 'الوصف',
    cliFlagLabel: 'علم',
    cliMissingCommand: 'لم يتم العثور على بيانات مرجعية للأمر "{command}".',
    cliRequiredTag: 'مطلوب',
    schemaFieldColumn: 'الحقل',
    schemaTypeColumn: 'النوع',
    schemaDefaultColumn: 'الافتراضي',
    schemaDescriptionColumn: 'الوصف',
    schemaRequiredTag: 'مطلوب',
    schemaSecretTag: 'سري',
    schemaSecretBadge: 'حساس',
    schemaLocationLabel: 'الموقع',
    schemaLocationFile: 'معرّف في `{file}`.',
    schemaMissing: 'لم يتم العثور على مخطط باسم "{schema}".',
    schemaEmpty: 'لا يعرّف هذا المخطط أي حقول.',
    placeholder: '—',
    boolTrue: 'true',
    boolFalse: 'false',
    capabilityColumn: 'الإمكانية',
    statusColumn: 'الحالة',
    targetColumn: 'الهدف',
    supportedLabel: 'مدعوم',
    capabilityMissing: 'لم يتم العثور على بيانات الإمكانيات.',
    apiEmpty: 'لا توجد مدخلات مرجعية لواجهة البرمجة.',
    apiDefaultPrefix: 'افتراضي {value}',
    apiKindClass: 'صنف',
    apiKindFunction: 'دالة',
    apiKindInterface: 'واجهة',
    apiKindType: 'نوع',
    apiKindConstant: 'ثابت',
    apiKindEndpoint: 'نقطة نهاية',
    apiMemberMethod: 'طريقة',
    apiMemberProperty: 'خاصية',
    apiNameColumn: 'الرمز',
    apiKindColumn: 'النوع',
    apiSignatureColumn: 'التوقيع',
    apiDescriptionColumn: 'الوصف',
    apiMethodsCount: '{count} أعضاء',
    dependenciesTitle: 'التبعيات',
    expandLabel: 'توسيع',
    collapseLabel: 'طي',
    emptyDependencies: 'لا توجد تبعيات معلنة.',
  },
}
