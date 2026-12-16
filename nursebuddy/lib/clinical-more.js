// 定义为文献归纳，操作性定义和护理情境为教学示例。PMID 指向题录，PMC 指向公开全文，DOI 指向出版入口。
const nursingMore = [
  {
    id: "cc13", type: "concept", name: "失志综合征", abbr: "Demoralization syndrome", group: "肿瘤护理",
    intro: "患者仍能享受与亲友相处的时光，却觉得自己应付不了眼前处境，也看不到继续努力的意义。",
    sections: [
      { title: "理论性定义", body: "Kissane 等在姑息照护中描述了一组以无望、意义感丧失和存在性痛苦为核心的体验。当患者感到自己无力应对疾病带来的变化时，原来支撑生活的目标也可能失去意义。" },
      { title: "操作性定义示例", body: "在肿瘤支持照护门诊初访和四周后，由同一患者填写失志量表第二版（DS-II）。以初访总分描述当时失志程度，以随访总分减初访总分描述变化，同时记录两次访视之间的治疗阶段。" },
      { title: "相关工具与使用注意", body: "DS-II 有 16 个条目，涉及意义与目标、痛苦与应对能力。使用前核实目标语言版本和计分要求。失志程度属于连续变量，单份问卷不能确立精神科诊断。" },
      { title: "相近概念区分", body: "失志关注“我应付不了，接下来还有什么意义”。抑郁评估还要考察持续情绪低落、兴趣或愉悦感下降等表现。两者可以共存，偶尔感到快乐也不能排除抑郁。" },
      { title: "护理情境与变量关联", body: "患者说“孙女来时我挺开心，可接下来的日子不知道为谁过”。研究可同时记录失志、社会支持和抑郁症状，考察支持水平与失志的关联，并报告控制症状负担后关联是否变化。" }
    ],
    refs: [
      { title: "Kissane DW 等（2001）· Demoralization syndrome--a relevant psychiatric diagnosis for palliative care · PMID 11324179", url: "https://pubmed.ncbi.nlm.nih.gov/11324179/" },
      { title: "Robinson S 等（2016）· Refinement and revalidation of the demoralization scale: The DS-II-internal validity · PMID 27171617", url: "https://pubmed.ncbi.nlm.nih.gov/27171617/" },
      { title: "Robinson S 等（2016）· Refinement and revalidation of the demoralization scale: The DS-II-external validity · PMID 27171544", url: "https://pubmed.ncbi.nlm.nih.gov/27171544/" },
      { title: "DS-II 研制与内部效度研究 · DOI 10.1002/cncr.30015", url: "https://doi.org/10.1002/cncr.30015" }
    ]
  },
  {
    id: "cc14", type: "concept", name: "习得性无助", abbr: "Learned helplessness", group: "心理护理",
    intro: "反复经历努力与结果脱节后，一个人可能逐渐预期“做什么都没用”，在有机会改变结果时也减少尝试。",
    sections: [
      { title: "理论性定义", body: "Abramson 等的归因模型关注个体怎样解释无法控制的结果。把原因看成长期不变，可能使无助预期持续更久。把原因看成处处适用，可能使这种预期扩展到其他任务。" },
      { title: "操作性定义示例", body: "在康复入组时由患者填写习得性无助量表（LHS）。随后两周另记本人可参与的训练次数与主动尝试次数，预先排除因检查冲突而无法参加的安排。没有可参与机会者单列。" },
      { title: "相关工具与使用注意", body: "Quinless 和 Nelson 的 LHS 含 20 个条目。选用时核对译本及适用人群。量表反映当前自报体验，单次测量无法还原无助预期如何形成，训练参与率应作为单独变量。" },
      { title: "相近概念区分", body: "自我效能低更接近“我做不到这个动作”。无助预期更接近“就算做到也改变不了结果”。疼痛、疲劳或缺少辅助设备同样可能使人减少尝试。" },
      { title: "护理情境与变量关联", body: "一位患者说“练了几次还是一样，我不想再试了”。可考察入组 LHS 得分与后续主动尝试比例的关系，同时记录疼痛和可获得的协助，避免将低参与直接归为无助。" }
    ],
    refs: [
      { title: "Abramson LY、Seligman ME、Teasdale JD（1978）· Learned helplessness in humans: critique and reformulation · PMID 649856", url: "https://pubmed.ncbi.nlm.nih.gov/649856/" },
      { title: "Quinless FW、Nelson MA（1988）· Development of a measure of learned helplessness · PMID 3340571", url: "https://pubmed.ncbi.nlm.nih.gov/3340571/" },
      { title: "The Hopelessness Theory of Depression: A Quarter Century in Review · 理论背景综述公开全文 · PMC4689589", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4689589/" }
    ]
  },
  {
    id: "cc15", type: "concept", name: "自我感受负担", abbr: "Self-perceived burden", group: "家庭护理",
    intro: "接受照护的人担心自己的疾病或依赖给亲友带来困难，并因此感到内疚、难过或亏欠。",
    sections: [
      { title: "理论性定义", body: "自我感受负担从患者的视角理解照护关系。患者察觉亲友付出时间、体力或金钱，认为自己难以回报，由此产生负担感。即使照护者愿意付出，这种体验也可能存在。" },
      { title: "操作性定义示例", body: "在维持性血液透析患者随访时，先明确本次所指的主要照护者，再由患者完成自我感受负担量表（SPBS）。如同时调查照护者，用研究编码配对，两人独立作答，分别保存得分。" },
      { title: "相关工具与使用注意", body: "Cousineau 等在血液透析门诊检验了 25 条目版本并提出 10 条目简版。方案中写明所选版本、回答者和计分规则。不同长度版本的原始总分不能直接比较。" },
      { title: "相近概念区分", body: "自我感受负担回答“我觉得自己给别人添了多少麻烦”。照护负担回答“承担照护让我有多吃力”。陪护时长属于客观投入，三类信息可以不一致。" },
      { title: "护理情境与变量关联", body: "患者反复说“女儿又为我请假了”，女儿最担心的却是交通安排。可研究患者得分与照护者自报负担的相关程度，并按共同居住情况描述配对差异，避免由一方代答。" }
    ],
    refs: [
      { title: "Cousineau N 等（2003）· Measuring chronic patients' feelings of being a burden to their caregivers: development and preliminary validation of a scale · PMID 12544548", url: "https://pubmed.ncbi.nlm.nih.gov/12544548/" },
      { title: "McPherson CJ 等（2007）· Self-perceived burden to others: patient and family caregiver correlates · PMID 18069434", url: "https://pubmed.ncbi.nlm.nih.gov/18069434/" },
      { title: "SPBS 开发研究 · DOI 10.1097/00005650-200301000-00013", url: "https://doi.org/10.1097/00005650-200301000-00013" }
    ]
  },
  {
    id: "cc16", type: "concept", name: "心理压力", abbr: "Psychological stress", group: "心理护理",
    intro: "相同的工作量或照护任务，不同人可能感到压力很不一样。这里以“感知压力”说明如何测量这类主观体验。",
    sections: [
      { title: "理论性定义", body: "心理压力涉及个体对环境要求及自身应对资源的评价。Cohen 等提出的感知压力着重反映近期生活在多大程度上令人感到难以预测、难以掌控或负荷过重。" },
      { title: "操作性定义示例", body: "在同一排班周期末，由护士填写 10 条目感知压力量表（PSS-10），回顾过去一个月。将总分作为连续变量，从同一时段的排班记录汇总夜班次数和临时调班次数。" },
      { title: "相关工具与使用注意", body: "PSS-10 有中国护士样本的测量学研究。按所用版本处理反向条目并核对缺失值。该量表反映总体生活压力，研究若只关注工作来源，还需单独记录工作情境。" },
      { title: "相近概念区分", body: "夜班次数描述压力源，感到生活难以掌控描述主观评价，焦虑还涉及担忧和紧张等体验。一次忙班结束时的即时紧张与过去一个月的总体压力有不同时间范围。" },
      { title: "护理情境与变量关联", body: "两名护士夜班次数相同，其中一人常临时调班。可比较临时调班频率与感知压力的关联，同时考虑同期家庭照护任务。横断面结果不足以说明调班引起压力变化。" }
    ],
    refs: [
      { title: "Cohen S、Kamarck T、Mermelstein R（1983）· A global measure of perceived stress · PMID 6668417", url: "https://pubmed.ncbi.nlm.nih.gov/6668417/" },
      { title: "Du X 等（2023）· Psychometric testing of the 10-item perceived stress scale for Chinese nurses · PMID 37964241", url: "https://pubmed.ncbi.nlm.nih.gov/37964241/" },
      { title: "Du X 等（2023）· 中国护士 PSS-10 研究公开全文 · PMC10647153", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC10647153/" }
    ]
  },
  {
    id: "cc17", type: "concept", name: "同情心疲乏", abbr: "Compassion fatigue", group: "护士身心健康",
    intro: "持续接触他人的创伤与痛苦后，照护者可能感到情绪被耗尽，越来越难保持原有的情感投入。",
    sections: [
      { title: "理论性定义", body: "护理文献常用这一概念描述助人者在长期共情投入中出现的心理消耗。不同研究对概念边界有不同处理。采用中文同情心疲乏简表的研究可从继发性创伤和职业倦怠两个方面描述。" },
      { title: "操作性定义示例", body: "某急诊护理研究在排班周期结束时邀请护士匿名自评，分别报告两个维度的得分。同期记录参与重大抢救的班次数和可获得的同伴支持，以护士个人为分析单位。" },
      { title: "相关工具与使用注意", body: "Sun 等在中国医务人员和消防员样本中检验了中文简表（C-CF-Short Scale）。使用时核对适用人群和维度结构。若量表已含倦怠维度，再用该维度预测总分容易夸大联系。" },
      { title: "相近概念区分", body: "职业倦怠可以出现在多种持续工作压力下。继发性创伤强调间接接触他人创伤后的反应。身体困倦、短暂沉默或需要休息，都不足以判断护士是否失去同情心。" },
      { title: "护理情境与变量关联", body: "一名护士下班后反复想起抢救现场，另一名护士更常提到长期加班后的耗竭。可分别考察两类体验与接触经历、夜班和同伴支持的关联，仅以保护隐私的汇总结果反馈团队。" }
    ],
    refs: [
      { title: "Joinson C（1992）· Coping with compassion fatigue · PMID 1570090", url: "https://pubmed.ncbi.nlm.nih.gov/1570090/" },
      { title: "Jenkins B、Warren NA（2012）· Concept analysis: compassion fatigue and effects upon critical care nurses · PMID 22948373", url: "https://pubmed.ncbi.nlm.nih.gov/22948373/" },
      { title: "Sun B 等（2016）· Validation of the Compassion Fatigue Short Scale among Chinese medical workers and firefighters: a cross-sectional study · PMID 27363817", url: "https://pubmed.ncbi.nlm.nih.gov/27363817/" },
      { title: "Sun B 等（2016）· 中文同情心疲乏简表验证研究公开全文 · PMC4932253", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4932253/" }
    ]
  },
  {
    id: "cc18", type: "concept", name: "经济毒性", abbr: "Financial toxicity", group: "肿瘤护理",
    intro: "患者和家庭因疾病及治疗承受的经济困难，包括实际支付压力、生活安排改变和对未来开销的担忧。",
    sections: [
      { title: "理论性定义", body: "肿瘤护理研究用经济毒性描述治疗相关支出、收入损失及其伴随的财务困扰。即使已有医疗保险，自付费用、交通费用和误工仍可能挤占家庭原有的生活开支。" },
      { title: "操作性定义示例", body: "在门诊随访时使用 FACIT-COST，按该版规定回顾过去七天。另表记录过去一个月的自付费用、交通住宿费和误工情况，分析时明确两个时间窗口，并允许受访者跳过敏感的收入问题。" },
      { title: "相关工具与使用注意", body: "COST 衡量患者报告的经济体验。按原验证研究的计分方向，得分越低表示经济毒性越重。核对所用版本与计分指南，以连续得分报告，避免直接移用其他地区的分界值。" },
      { title: "相近概念区分", body: "医疗费用说明花了多少钱。经济毒性还看这些支出对家庭意味着什么。相同的自付费用，可能由一个家庭的储蓄覆盖，也可能迫使另一个家庭削减日常开销。" },
      { title: "护理情境与变量关联", body: "患者说“治疗费能报一部分，往返车费和请假让我最发愁”。可研究 COST 得分与生活质量的关联，分别考虑家庭可支配收入和治疗阶段，并在图表中注明分数方向。" }
    ],
    refs: [
      { title: "Zafar SY 等（2013）· The financial toxicity of cancer treatment: a pilot study assessing out-of-pocket expenses and the insured cancer patient's experience · PMID 23442307", url: "https://pubmed.ncbi.nlm.nih.gov/23442307/" },
      { title: "de Souza JA 等（2014）· The development of a financial toxicity patient-reported outcome in cancer: The COST measure · PMID 24954526", url: "https://pubmed.ncbi.nlm.nih.gov/24954526/" },
      { title: "de Souza JA 等（2017）· Measuring financial toxicity as a clinically relevant patient-reported outcome: The validation of the COmprehensive Score for financial Toxicity (COST) · PMID 27716900", url: "https://pubmed.ncbi.nlm.nih.gov/27716900/" },
      { title: "de Souza JA 等（2017）· COST 验证研究公开全文 · PMC5298039", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC5298039/" },
      { title: "FACIT · FACIT-COST 工具说明与回顾时段", url: "https://www.facit.org/measures/facit-cost" }
    ]
  },
  {
    id: "cc19", type: "concept", name: "疾病不确定感", abbr: "Uncertainty in illness", group: "心理护理",
    intro: "患者面对症状、检查或病程变化时，难以理解这些线索意味着什么，也难以预料接下来会怎样。",
    sections: [
      { title: "理论性定义", body: "在 Mishel 的疾病不确定感理论中，当疾病线索含糊、信息不完整或事件难以预测时，个体可能无法对疾病相关事件作出明确解释。研究还可以关注患者如何评价和应对这种不确定性。" },
      { title: "操作性定义示例", body: "在住院患者等待检查结果期间和听取结果说明后分别施测疾病不确定感量表（MUIS）。记录两次测量距结果说明的时间，并注明患者是否已从其他渠道获知结果。" },
      { title: "相关工具与使用注意", body: "MUIS 选版要匹配患者、家属等回答者及住院或社区场景。研究中注明版本、条目数、计分方向及译本来源。若家属也接受调查，应单独呈现其得分。" },
      { title: "相近概念区分", body: "不了解某项检查流程属于具体知识缺口。即使完全理解检查流程，患者仍可能无法判断结果对今后生活的意义。焦虑则反映伴随的情绪体验，可另行测量。" },
      { title: "护理情境与变量关联", body: "患者能复述检查安排，却问“这次结果能不能解释为什么症状总反复？”可比较说明前后的不确定感和焦虑变化，另记结果内容及病情变化，避免把差异全部归于一次沟通。" }
    ],
    refs: [
      { title: "Mishel MH（1988）· Uncertainty in illness · PMID 3203947", url: "https://pubmed.ncbi.nlm.nih.gov/3203947/" },
      { title: "Mishel MH（1981）· The measurement of uncertainty in illness · PMID 6912987", url: "https://pubmed.ncbi.nlm.nih.gov/6912987/" },
      { title: "Mishel MH（1984）· Perceived uncertainty and stress in illness · PMID 6567948", url: "https://pubmed.ncbi.nlm.nih.gov/6567948/" },
      { title: "疾病不确定感理论 · DOI 10.1111/j.1547-5069.1988.tb00082.x", url: "https://doi.org/10.1111/j.1547-5069.1988.tb00082.x" }
    ]
  },
  {
    id: "cc20", type: "concept", name: "照护准备度", abbr: "Caregiver preparedness", group: "家庭护理",
    intro: "家庭照护者主观上觉得自己为承担日常照护、情绪支持、日程协调和压力应对做好了多少准备。",
    sections: [
      { title: "理论性定义", body: "Archbold 等把照护准备度放在家庭照护角色中理解。照护者对能否承担即将到来的任务有自己的判断，这种判断可能随患者需要、照护经验和可获得的帮助而变化。" },
      { title: "操作性定义示例", body: "在卒中患者出院前一天和回家两周后，邀请同一位主要家庭照护者填写照护准备度量表。以两次得分描述变化，另记是否有其他家人分担。若主要照护者更换，将新答卷单列。" },
      { title: "相关工具与使用注意", body: "照护准备度量表（Caregiver Preparedness Scale，CPS）常用版本包含 8 个条目。Pucciarelli 等报告了卒中患者照护者样本的测量学结果。研究使用前核实本地译本和计分方法。" },
      { title: "相近概念区分", body: "准备度关注“我觉得准备好了吗”。照护能力可以通过实际操作观察。照护负担关注承担任务后的劳累和压力。三者可分别测量，避免用自报准备度代替技能考核。" },
      { title: "护理情境与变量关联", body: "照护者能够完成日常协助，却不知道自己上班时谁能接替。可考察出院前准备度与回家后角色压力的关系，同时记录患者功能状态、是否有替班者和既往照护经验。" }
    ],
    refs: [
      { title: "Archbold PG 等（1990）· Mutuality and preparedness as predictors of caregiver role strain · PMID 2270302", url: "https://pubmed.ncbi.nlm.nih.gov/2270302/" },
      { title: "Pucciarelli G 等（2014）· Psychometric properties of the Caregiver Preparedness Scale in caregivers of stroke survivors · PMID 25239706", url: "https://pubmed.ncbi.nlm.nih.gov/25239706/" },
      { title: "Development and psychometric testing of the Spanish version of the Caregiver Preparedness Scale · 西班牙语版验证研究公开全文 · PMC8046102", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8046102/" },
      { title: "卒中照护者 CPS 验证研究 · DOI 10.1016/j.hrtlng.2014.08.004", url: "https://doi.org/10.1016/j.hrtlng.2014.08.004" }
    ]
  },
  {
    id: "cc21", type: "concept", name: "症状负担", abbr: "Symptom burden", group: "肿瘤护理",
    intro: "患者同时经历多种症状时，既要看症状有多重，也要看这些症状怎样干扰活动、工作和日常交往。",
    sections: [
      { title: "理论性定义", body: "症状负担描述症状给个体带来的总体影响，具有主观性、多维性和随时间变化的特点。肿瘤护理中常把患者报告的症状严重程度和生活干扰作为两个互补的观察方面。" },
      { title: "操作性定义示例", body: "在同一治疗周期的两个预定随访点使用安德森症状评估量表（MDASI）核心版。每次均回顾过去 24 小时，按手册分别计算症状严重程度和生活干扰的平均分，另列患者报告最重的症状。" },
      { title: "相关工具与使用注意", body: "MDASI 核心版含 13 项症状严重程度和 6 项生活干扰内容。专病模块可能另有条目。跨组比较时标明共享项目和缺失处理规则，避免将未作答当作没有症状。" },
      { title: "相近概念区分", body: "症状数目只表示出现了几种症状。症状群研究关注哪些症状一起出现或彼此关联。症状负担研究进一步关注这些体验对患者造成多大的困扰和功能影响。" },
      { title: "护理情境与变量关联", body: "两位患者都报告疲乏、疼痛和睡眠不佳，其中一人仍能做饭，另一人已无法完成原有家务。可分析症状严重程度与生活干扰的关系，并按治疗周期和原有活动能力分层描述。" }
    ],
    refs: [
      { title: "Gapstur RL（2007）· Symptom burden: a concept analysis and implications for oncology nurses · PMID 17573326", url: "https://pubmed.ncbi.nlm.nih.gov/17573326/" },
      { title: "Cleeland CS 等（2000）· Assessing symptom distress in cancer patients: the M.D. Anderson Symptom Inventory · PMID 11013380", url: "https://pubmed.ncbi.nlm.nih.gov/11013380/" },
      { title: "Cleeland CS（2007）· Symptom burden: multiple symptoms and their impact as patient-reported outcomes · PMID 17951226", url: "https://pubmed.ncbi.nlm.nih.gov/17951226/" },
      { title: "MD Anderson 癌症中心 · MDASI 工具和版本说明", url: "https://www.mdanderson.org/research/departments-labs-institutes/departments-divisions/symptom-research/symptom-assessment-tools/md-anderson-symptom-inventory.html" },
      { title: "症状负担概念分析 · DOI 10.1188/07.ONF.673-680", url: "https://doi.org/10.1188/07.ONF.673-680" }
    ]
  },
  {
    id: "cc22", type: "concept", name: "患者激活", abbr: "Patient activation", group: "健康教育",
    intro: "患者认识到自己在健康管理中的作用，具备相关知识、技能和信心，并能尝试将这些能力用到日常生活中。",
    sections: [
      { title: "理论性定义", body: "Hibbard 等将患者激活概括为参与自身健康管理的准备与能力。研究关注患者是否理解自己的角色、知道可以做什么、有把握开始行动，以及遇到困难时能否维持行动。" },
      { title: "操作性定义示例", body: "慢病门诊初访时由患者本人完成患者激活量表简版（PAM-13），按指定方法取得激活得分。随访四周，另记双方约定的自我管理任务中哪些已完成、哪些遇到障碍。" },
      { title: "相关工具与使用注意", body: "原始 PAM 为 22 个条目，后续研究开发了 13 条目简版。使用前确认版本、许可和配套计分方法。未经核实的简单加总或自行分段，无法替代原工具的标准化得分和等级。" },
      { title: "相近概念区分", body: "健康素养关注获取、理解和使用健康信息的能力。自我效能强调完成特定任务的信心。患者激活还包括主动承担管理角色及持续行动的准备。一次按时复诊只反映某一次行为。" },
      { title: "护理情境与变量关联", body: "患者能解释复诊要求，也会在日历中设提醒，但临时调班后不知道怎样改约。研究可观察初访激活得分与随访任务完成情况的关联，并记录预约渠道是否方便、家属有没有代办。" }
    ],
    refs: [
      { title: "Hibbard JH 等（2004）· Development of the Patient Activation Measure (PAM): conceptualizing and measuring activation in patients and consumers · PMID 15230939", url: "https://pubmed.ncbi.nlm.nih.gov/15230939/" },
      { title: "Hibbard JH 等（2005）· Development and testing of a short form of the patient activation measure · PMID 16336556", url: "https://pubmed.ncbi.nlm.nih.gov/16336556/" },
      { title: "Hibbard JH 等（2004）· PAM 开发研究公开全文 · PMC1361049", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC1361049/" },
      { title: "Hibbard JH 等（2005）· PAM 简版开发研究公开全文 · PMC1361231", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC1361231/" }
    ]
  },
  {
    id: "cc23", type: "concept", name: "希望", abbr: "Hope", group: "心理护理",
    intro: "即使未来仍不确定，人也可能对自己珍视的事情抱有期待，从当下可做的事和与他人的联结中看到可能。",
    sections: [
      { title: "理论性定义", body: "Dufault 与 Martocchio 将希望描述为动态、多维的体验。它既可表现为对未来总体的期待，也可以落在某个具体心愿上。随着病程变化，希望的对象和时间跨度也可能改变。" },
      { title: "操作性定义示例", body: "在支持照护初访和两周后，由患者完成赫斯希望指数（HHI），比较同一人的得分。另以开放式提问记录近期最盼望的一件事，分别分析心愿主题和量表结果。" },
      { title: "相关工具与使用注意", body: "Herth 的 HHI 是由较长的 Herth Hope Scale 改编而来的 12 条目工具。原研究涉及对未来的看法、积极期待和人际联结。报告分维度结果前需确认所用译本是否支持相应结构。" },
      { title: "相近概念区分", body: "乐观常指对总体结果持积极预期。希望可以寄托于一件很具体的事，例如和家人共进晚餐。患者即使理解疾病预后有限，也可以保留这样的目标。" },
      { title: "护理情境与变量关联", body: "患者最初希望尽快返岗，后来最盼望周末能和孩子一起读书。可研究希望水平与家庭支持、生活质量的关联，并用患者叙述解释目标怎样改变，避免把目标缩小解读为希望降低。" }
    ],
    refs: [
      { title: "Dufault K、Martocchio BC（1985）· Symposium on compassionate care and the dying experience. Hope: its spheres and dimensions · PMID 3846980", url: "https://pubmed.ncbi.nlm.nih.gov/3846980/" },
      { title: "Herth K（1992）· Abbreviated instrument to measure hope: development and psychometric evaluation · PMID 1430629", url: "https://pubmed.ncbi.nlm.nih.gov/1430629/" },
      { title: "HHI 开发研究 · DOI 10.1111/j.1365-2648.1992.tb01843.x", url: "https://doi.org/10.1111/j.1365-2648.1992.tb01843.x" }
    ]
  },
  {
    id: "cc24", type: "concept", name: "护理缺失", abbr: "Missed nursing care", group: "护理安全",
    intro: "患者在特定时间需要的护理中，哪些完全没有完成、只完成了部分，或超过了原定的适宜时间。",
    sections: [
      { title: "理论性定义", body: "Kalisch 等将护理缺失界定为必要护理的全部遗漏、部分遗漏或延迟。判断一项工作是否缺失，需先明确该患者当时是否需要这项护理，以及计划要求何时、在什么条件下完成。" },
      { title: "操作性定义示例", body: "以出院指导为例，分母是观察期内符合预先规定、确需该指导的出院人次。逐例核对，按时完成、延迟完成、部分遗漏和全部遗漏分开计数。情况不明者另报，预先规定重叠类别如何归类。" },
      { title: "相关工具与使用注意", body: "MISSCARE Survey 的 A 部分调查护理缺失情况，B 部分调查护士感知的原因。问卷结果反映填答者报告的情况。若另作病历核查，须分别报告核查口径、资料缺失和一致性。" },
      { title: "相近概念区分", body: "护理记录缺项可能来自漏记，仍需核实实际执行情况。患者知情拒绝、计划合理调整和现有证据不足应按研究方案独立标记。护理缺失与患者最终是否发生伤害也应分别记录。" },
      { title: "护理情境与变量关联", body: "患者出院前拿到资料，却未完成原计划的照护演示。可核实是否另约演示、是否已由其他人员完成，再考察各班次出院量与缺失比例的关联。班次数据不能直接归责于某名护士。" }
    ],
    refs: [
      { title: "Kalisch BJ（2006）· Missed nursing care: a qualitative study · PMID 16985399", url: "https://pubmed.ncbi.nlm.nih.gov/16985399/" },
      { title: "Kalisch BJ、Landstrom GL、Hinshaw AS（2009）· Missed nursing care: a concept analysis · PMID 19456994", url: "https://pubmed.ncbi.nlm.nih.gov/19456994/" },
      { title: "Kalisch BJ、Williams RA（2009）· Development and psychometric testing of a tool to measure missed nursing care · PMID 19423986", url: "https://pubmed.ncbi.nlm.nih.gov/19423986/" },
      { title: "MISSCARE 调查工具开发研究 · DOI 10.1097/NNA.0b013e3181a23cf5", url: "https://doi.org/10.1097/NNA.0b013e3181a23cf5" }
    ]
  }
]
if(typeof module!=='undefined')module.exports=nursingMore;
