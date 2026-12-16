// 量表导读和记录示例。条目原文、评分表及使用条件见各条来源。
const nursingScales = [
  {
    id: 'cs01', type: 'scale', name: '患者健康问卷九项版', abbr: 'PHQ-9', group: '心理健康',
    intro: '用于筛查成人近两周的抑郁症状，记录症状负担及随访变化。筛查结果需要结合临床访谈解释。',
    sections: [
      { title: '从哪段时间问起', body: '请受访者回顾过去两周。九项涉及兴趣与情绪、睡眠、精力、食欲、自我评价、注意力、动作节奏，以及死亡或自伤相关想法。保留各项答案，便于核对变化来自哪里。' },
      { title: '总分与功能影响', body: '每项按出现频率计 0～3 分，九项相加为 0～27 分。分数越高，症状负担越重。若所用版本另问日常功能受影响程度，将其单列。漏答和明确回答未出现要分开标记。' },
      { title: '单独核对第九项', body: '即使总分较低，死亡或自伤相关条目有阳性回答时，也应及时依本机构安全流程交由受训人员进一步评估并记录交接。该项分值本身不能判定风险等级。' },
      { title: '慢病随访怎么记录', body: '同一患者出院后复诊时，可并列记录两次日期、总分、变化明显的条目和生活影响。若近期因住院频繁夜醒，保留患者原答并另记睡眠环境，避免仅凭睡眠和疲劳得分推断病因。' }
    ],
    refs: [
      { title: 'El Camino Health 华人健康计划 · PHQ-9 简体中文表', url: 'https://www.elcaminohealth.org/sites/default/files/2024-03/chi-PHQ9-simpchi.pdf' },
      { title: 'Kroenke 等 · PHQ-9 原始验证研究', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1495268/' },
      { title: '华盛顿大学 AIMS 中心 · 第九项安全评估流程，第 7 页', url: 'https://aims.uw.edu/nyscc/training/wp-content/uploads/2024/03/Screening-and-Case-finding-Toolkit_Final_0.pdf#page=7' }
    ]
  },
  {
    id: 'cs02', type: 'scale', name: '广泛性焦虑量表七项版', abbr: 'GAD-7', group: '心理健康',
    intro: '记录成人过去两周焦虑症状的频率。适合门诊初筛和重复随访，单次分数不能确诊广泛性焦虑障碍。',
    sections: [
      { title: '七项关注什么', body: '按正式问卷分别了解紧张感、担忧的可控性与范围、放松困难、坐立不安、易激惹和恐惧预期。访谈时区分出现的天数与发作时有多难受。' },
      { title: '把频率记成分数', body: '每项按频率计 0～3 分。七项均有回答时求和，范围 0～21 分，分数越高表示受焦虑症状困扰越频繁。对工作、家务和人际交往的影响可另栏记录。' },
      { title: '候诊时很紧张怎么办', body: '在检查前访谈时，先明确回顾的是完整两周。把当天等待检查的紧张感记在情境栏，避免用此刻的感受替代两周内各项频率。复访保留相同的问法和时间窗。' },
      { title: '比较两次结果', body: '若两次总分相近，可核对担忧和坐立不安等条目是否向不同方向变化。对睡眠、工作或日常活动的影响仍需另行了解，不能用总分推断诱因或排除其他心理问题。' }
    ],
    refs: [
      { title: 'El Camino Health 华人健康计划 · GAD-7 简体中文表', url: 'https://www.elcaminohealth.org/sites/default/files/2024-05/chi-GAD7-simpchi.pdf' },
      { title: '英国东伦敦 NHS 基金会 · PHQ-9 与 GAD-7 英文表', url: 'https://www.elft.nhs.uk/sites/default/files/2024-08/2.%20PHQ9%20GAD7%20etc.pdf' }
    ]
  },
  {
    id: 'cs03', type: 'scale', name: '匹兹堡睡眠质量指数', abbr: 'PSQI', group: '症状评估',
    intro: '描述成人过去一个月的主观睡眠质量和日间影响。适合睡眠随访及护理研究，不能据此确定睡眠障碍的病因。',
    sections: [
      { title: '先分清三个时间量', body: '同时记录通常上床和起床的时刻、入睡所需分钟数、实际睡眠小时数。跨午夜要核对日期。例如在床八小时、实际睡六小时，习惯性睡眠效率为 75%，再按正式规则换算成分分。' },
      { title: '七个成分怎样汇总', body: '19 个自评条目形成主观睡眠质量、入睡时间、睡眠时长、习惯性睡眠效率、睡眠障碍、睡眠药物使用和日间功能七个成分。每个成分计 0～3 分，合计 0～21 分，越高表示睡眠质量越差。' },
      { title: '同住者的观察另存', body: '另有五个可选的同床者或室友报告项目，不计入总分。没有同住者时记录信息来源缺失，不能代填为没有相关表现。自评原值与七个成分分开存放，便于复核。' },
      { title: '住院期和随访期如何比较', body: '住院第三天填表时，回顾期通常还覆盖入院前的生活。标注回顾期及其中住院的天数。若只问昨夜睡得如何，单独记录当夜情况，避免把改短时间窗的结果当成标准 PSQI。' },
      { title: '查找中文版本', body: '匹兹堡大学量表页列出计分资料、翻译和使用条件。需要中文表时通过该页的 MAPI 入口核对地区及语言版本。电子化、改编或商业使用前须另核实相应许可。' }
    ],
    refs: [
      { title: '匹兹堡大学 · PSQI 原表、计分、翻译申请和使用条件', url: 'https://www.sleep.pitt.edu/psqi' },
      { title: '美国胸科学会 · PSQI 条目和七个成分', url: 'https://site.thoracic.org/assemblies/srn/sleep-related-questionnaires/psqi' },
      { title: 'Shirley Ryan AbilityLab · PSQI 计分和适用范围', url: 'https://www.sralab.org/rehabilitation-measures/pittsburgh-sleep-quality-index' }
    ]
  },
  {
    id: 'cs04', type: 'scale', name: 'Barthel 指数评定量表', abbr: 'Barthel', group: '功能与安全',
    intro: '按国家卫生健康委《护理分级》WS/T 431—2023 附录 A 了解住院患者日常生活自理能力，便于交接具体需要协助的环节。',
    sections: [
      { title: '十项日常活动', body: '把生活照料分成进食、洗澡、修饰、穿脱衣四项，排泄相关分为控制大便、控制小便和如厕三项，移动相关分为床椅转移、平地行走和上下楼梯三项。按实际完成情况逐项记录。' },
      { title: '同样需要帮助，分值可能不同', body: '附录 A 的各项满分和档次不同。以床椅转移为例，按独立、部分帮助、极大帮助或完全依赖分别计 15、10、5 或 0 分。十项相加为 0～100 分，得分越高表示越独立。' },
      { title: '出院交接怎样复核', body: '记录从床到椅和从椅回床两个方向分别需要谁协助、协助哪一步。若患者能自己进食却仍需协助转移，可将两项分开交接。总分相同的患者，所需支持可能不同。' },
      { title: '分值的解释范围', body: '本版自理能力分为重度依赖（≤40 分）、中度依赖（41～60 分）、轻度依赖（61～99 分）和无依赖（100 分）。护理分级还需考虑病情。儿童、精神疾病患者等可参照相应专科量表。' }
    ],
    refs: [
      { title: '国家卫生健康委 · WS/T 431—2023《护理分级》表 1 和附录 A', url: 'https://www.nhc.gov.cn/fzs/c100048/202309/794f2f3f51e34d10865a9d338e1c1236/files/1733125846184_66630.pdf#page=5' }
    ]
  },
  {
    id: 'cs05', type: 'scale', name: 'Braden 压力性损伤风险评估量表', abbr: 'Braden', group: '功能与安全',
    intro: '用于成人压力性损伤风险评估。本卡依据经典 Braden 量表，帮助交接人员找出风险来自哪些方面。',
    sections: [
      { title: '六个方面分别观察', body: '观察患者能否感知并表达受压不适、皮肤暴露于潮湿的程度、日常活动范围、独立调整体位的能力、通常的营养摄入，以及移动时的摩擦与剪切情况。记录观察依据和时间。' },
      { title: '活动与移动分开记', body: '例如患者大部分时间卧床，却能自行改变卧位。活动项记录离床和行走情况，移动项关注自主变换姿势的能力。仅凭卧床这一条信息，无法同时确定两项的分数。' },
      { title: '加总前检查分值方向', body: '经典版前五项各 1～4 分，摩擦与剪切力项为 1～3 分，合计 6～23 分。分数越低提示风险越高。交班时保留六项分值，防止某项下降被另一项上升抵消。' },
      { title: '复评和版本边界', body: '转科时将风险分项与本次皮肤检查所见分别记录。量表不能确定已有损伤的分期。机构使用 Braden Scale II 时，须核对新版说明和授权，避免混用两版条目描述。' }
    ],
    refs: [
      { title: '美国医疗保健研究与质量局 · 工具 3D 经典 Braden 量表', url: 'https://www.ahrq.gov/patient-safety/settings/hospital/resource/pressureulcer/tool/pu7b.html' },
      { title: 'Braden Scale 官方 · 新旧版本区别与许可查询', url: 'https://www.bradenscale.com/faqs-braden-scale-ii' }
    ]
  },
  {
    id: 'cs06', type: 'scale', name: 'Morse 跌倒风险评估量表', abbr: 'Morse', group: '功能与安全',
    intro: '梳理成人住院期间的跌倒相关因素。入院、转科、状况改变或发生跌倒后，可按本机构流程对照复评。',
    sections: [
      { title: '六项信息从哪里来', body: '从问诊与病历核对跌倒史和是否有多项诊断，床旁观察行走时使用的辅助方式、静脉输液或通路、步态，再了解患者对自身行动能力限制的认识。注明跌倒史所用回顾期。' },
      { title: '识别容易混淆的项目', body: '精神状态项关注患者能否认识自身行动限制。记录患者怎样描述独自下床的能力，再与实际需要的帮助对照。能准确说出姓名和地点，仍可能高估自己的行走能力。' },
      { title: '按权重求和', body: '六项各有不同权重，按表选取对应分值后相加，范围 0～125 分。以行走辅助为例，美国退伍军人事务部口袋卡将使用手杖或助行器计 15 分，扶家具行走计 30 分，两档不相加。' },
      { title: '转科时怎么用', body: '若患者从扶家具行走改为使用助行器，交接时写明观察日期和变化的分项，同时复核其余因素。较高分提示风险因素较多或权重较高，不能直接换算成跌倒概率。风险分层按本机构采用的版本解释。' }
    ],
    refs: [
      { title: '美国退伍军人事务部 · Morse 评分口袋卡', url: 'https://www.patientsafety.va.gov/docs/fallsToolkit/morse_falls_pocket_card.pdf' },
      { title: '内布拉斯加大学医学中心 · 住院跌倒工具和计分范围对照', url: 'https://www.unmc.edu/patient-safety/_documents/roadmap/common-fall-risk-assessment-tools.pdf#page=3' }
    ]
  },
  {
    id: 'cs07', type: 'scale', name: '疼痛数字评分量表', abbr: 'NRS', group: '症状评估',
    intro: '用一个数字记录能理解数值含义并表达感受的患者自报疼痛强度。这里介绍 0～10 分的十一点评分法。',
    sections: [
      { title: '先约定部位和时点', body: '让患者用口述或指认数字的方式给出分值。0 表示无痛，10 表示能想象的最强疼痛。若同时有多个疼痛部位，先明确本次评的是哪一处，并注明当前、过去一天平均或最强疼痛等时间口径。' },
      { title: '记录一个分数需要哪些信息', body: '这是单项强度评分，无需加总。可将时间、部位、静息或活动状态、患者原始分值和报告方式放在同一行。若另问疼痛对睡眠或活动的影响，单独记录。' },
      { title: '术后随访示例', body: '同一部位可分别记录静息时和日常活动时的疼痛分值。下次随访将静息与静息、同类活动与同类活动逐一比较。把昨天活动时的分数与今天静息时的分数直接相减，容易误读变化。' },
      { title: '无法自报时', body: '若患者当时不能理解数字或无法可靠表达，记录未能完成及原因，依机构流程选择适用的其他评估工具。不能将无应答记作 0 分，也不能凭表情替患者填写自报分数。' }
    ],
    refs: [
      { title: '美国退伍军人事务部 · 疼痛 NRS 图示和询问方法，第 15 页', url: 'https://www.va.gov/PAINMANAGEMENT/docs/TOOLKIT.pdf#page=15' },
      { title: 'Shirley Ryan AbilityLab · 数字疼痛评分工具说明', url: 'https://www.sralab.org/rehabilitation-measures/numeric-pain-rating-scale' }
    ]
  },
  {
    id: 'cs08', type: 'scale', name: '世界卫生组织五项身心健康指数', abbr: 'WHO-5', group: '心理健康',
    intro: '通过五项积极体验了解受访者近两周的主观幸福感，适合在康复或慢病随访中补充了解生活状态。',
    sections: [
      { title: '五项关注积极体验', body: '受访者回顾过去两周的愉快心境、放松感、活力、醒后休息感和日常兴趣。各项按这些体验出现的时间比例作答。记录本人感受，避免依据家属印象或活动次数代填。' },
      { title: '分清原始分和百分制分', body: '每项 0～5 分，五项相加得到 0～25 分的原始分，乘以 4 可转换为 0～100 分。分数越高表示自报身心状态越好。两种表示方法应标明量程，避免重复换算。' },
      { title: '随访登记示例', body: '假设一次完整作答的原始分为 16 分，百分制为 64 分。若上次记录为 60/100，本次应比较 64/100 与 60/100。可进一步核对哪些积极体验发生变化，记录同期生活事件。' },
      { title: '与症状筛查一起看', body: 'WHO-5 的分值方向与 PHQ-9、GAD-7 不同。联合展示时为各列写明高分含义，不将分数相加。较低的幸福感不能单独确定抑郁诊断。中文表版本信息见世界卫生组织发布页。' }
    ],
    refs: [
      { title: '世界卫生组织 · WHO-5 原版和多语种入口', url: 'https://www.who.int/publications/m/item/WHO-UCN-MSD-MHE-2024.01' },
      { title: '世界卫生组织网站收录 · WHO-5 中文表与计分说明', url: 'https://cdn.who.int/media/docs/default-source/mental-health/five-well-being-index-%28who-5%29/who5_chinese_pr.pdf' }
    ]
  }
]
if(typeof module!=='undefined')module.exports=nursingScales;
