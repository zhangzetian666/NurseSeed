// 病区情境为原创教学示例。出处链接区分书目记录、出版入口与公开全文。
const nursingCore = [
  {
    id: "cc01", type: "concept", name: "心理韧性", abbr: "Resilience", group: "心理护理",
    intro: "遇到困难后，患者如何调整做法、动用支持，重新参与自己重视的生活。",
    sections: [
      { title: "看一段经历", body: "心理韧性既指面对逆境时逐步适应的过程，也可指适应的结果。了解原先的生活、这次发生的变化、尝试过的办法和可获得的帮助，才能看清调整过程。" },
      { title: "哭泣与适应可以同时发生", body: "一位患者谈到住院时会流泪，也能主动与同事交接工作。情绪表达、求助意愿和恢复日常活动是不同线索，单凭表现平静很难判断韧性。" },
      { title: "病区交接示例", body: "“她最担心缺席孩子的家长会。昨天还不愿谈，今天已约好和老师通话，希望明天再讨论工作安排。她同意把这个计划告诉下一班。”" },
      { title: "随访怎么记", body: "同一件事按时间记下困难、应对行为、支持来源和本人评价。研究时注明距事件发生的时间与随访窗口，避免把暂时需要帮助的人归为低韧性。" }
    ],
    refs: [
      { title: "Earvolino-Ramirez M（2007）· Resilience: a concept analysis · PMID 17474940", url: "https://pubmed.ncbi.nlm.nih.gov/17474940/" },
      { title: "DOI 10.1111/j.1744-6198.2007.00070.x", url: "https://doi.org/10.1111/j.1744-6198.2007.00070.x" },
      { title: "APA 心理学词典 · Resilience", url: "https://dictionary.apa.org/resilience" }
    ]
  },
  {
    id: "cc02", type: "concept", name: "自我效能", abbr: "Self-efficacy", group: "心理护理",
    intro: "一个人对自己能否在特定条件下完成某件事的判断。",
    sections: [
      { title: "把任务说具体", body: "“回家后能独自用手机查到复诊地点吗？”限定了情境、行动和完成条件。换成在护士陪同下查询，同一个人对能否做到的判断可能不同。" },
      { title: "分开看信心、价值和表现", body: "“查地址很有用”表达对结果的期待，“我能查到”表达信心，实际找到正确地点才是任务表现。三种信息可以分别获得。" },
      { title: "床旁对话示例", body: "患者说自己一定能办好复诊。护士追问“如果女儿不在身边，您觉得哪一步最难？”患者指出能打开软件，但担心分不清院区。" },
      { title: "科研记录", body: "可在演示前后用相同问法记录本人对独立查询的把握，另记实际完成情况及是否需要提示。自编问题应注明用途和选项，避免当作经过验证的量表。" }
    ],
    refs: [
      { title: "Bandura A（1977）· Self-efficacy: toward a unifying theory of behavioral change · PMID 847061", url: "https://pubmed.ncbi.nlm.nih.gov/847061/" },
      { title: "DOI 10.1037/0033-295X.84.2.191", url: "https://doi.org/10.1037/0033-295X.84.2.191" },
      { title: "APA 心理学词典 · Self-efficacy", url: "https://dictionary.apa.org/self-efficacy" }
    ]
  },
  {
    id: "cc03", type: "concept", name: "照护负担", abbr: "Caregiver burden", group: "家庭护理",
    intro: "照护者感到照护任务超出可承受范围时，在时间、身体、情绪和社会生活等方面的体验。",
    sections: [
      { title: "从照护者的日常问起", body: "先了解谁负责陪护、家务与联络，再邀请本人谈最受影响的生活部分。照护安排和可用资源改变后，原本能承受的任务也可能变得困难。" },
      { title: "时长和感受分开记录", body: "相同的陪护时长，对能调班的人和可能因此失去工作的人，意义相差很大。仅根据陪护时间、亲属关系或抱怨次数推测负担容易遗漏困难。" },
      { title: "交接示例", body: "“主要照护者说，最吃力的是夜里陪床后还要赶早班。她愿意和家人讨论轮换安排，但希望暂时保留自己的收入信息。”" },
      { title: "研究怎么比较", body: "明确主要照护者的确定方式和回顾时段，分别收集陪护时长、替班情况及自报压力。随访时如换了照护者，应标明身份变化再解释前后差异。" }
    ],
    refs: [
      { title: "Chou KR（2000）· Caregiver burden: a concept analysis · PMID 11151480", url: "https://pubmed.ncbi.nlm.nih.gov/11151480/" },
      { title: "DOI 10.1053/jpdn.2000.16709", url: "https://doi.org/10.1053/jpdn.2000.16709" },
      { title: "Liu Z 等（2020）· Caregiver burden: A concept analysis · PMID 33195757", url: "https://pubmed.ncbi.nlm.nih.gov/33195757/" },
      { title: "Liu Z 等（2020）· 公开全文 · PMC7644552", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7644552/" },
      { title: "DOI 10.1016/j.ijnss.2020.07.012", url: "https://doi.org/10.1016/j.ijnss.2020.07.012" }
    ]
  },
  {
    id: "cc04", type: "concept", name: "社会支持", abbr: "Social support", group: "家庭护理",
    intro: "亲友、同伴或社区能提供的倾听、信息、实际协助和经济方面的帮助。",
    sections: [
      { title: "画出能用的支持网络", body: "围绕一件具体困难，了解谁愿意听、谁能提供信息、谁能拨出时间帮忙。对患者来说，帮助是否合乎需要、是否方便开口，都会影响支持的可用性。" },
      { title: "区分可得和已得到", body: "“有事可以找邻居”说明本人感到有人可求助，“邻居昨天代取了材料”记录了已经发生的帮助。探望人数很难反映这两方面。" },
      { title: "出院准备示例", body: "“家人都在外地，可以电话陪伴。本人担心取材料路远，已与社区志愿者确认可代取，尚未确定日期。本人同意继续联系志愿者。”" },
      { title: "做一张随访表", body: "每种需求分别记来源、可提供的帮助、实际获得情况和本人满意度。研究资料可用关系类别代替姓名与联系方式，并把拒绝帮助和无人可帮分开。" }
    ],
    refs: [
      { title: "Langford CP 等（1997）· Social support: a conceptual analysis · PMID 9004016", url: "https://pubmed.ncbi.nlm.nih.gov/9004016/" },
      { title: "DOI 10.1046/j.1365-2648.1997.1997025095.x", url: "https://doi.org/10.1046/j.1365-2648.1997.1997025095.x" },
      { title: "美国国家癌症研究所 · Social support", url: "https://www.cancer.gov/publications/dictionaries/cancer-terms/def/social-support" }
    ]
  },
  {
    id: "cc05", type: "concept", name: "压力性损伤", abbr: "Pressure injury", group: "护理安全",
    intro: "局部皮肤或深部组织因压力或压力与剪切力共同作用而受损，可能发生在骨隆突或器械接触处。",
    sections: [
      { title: "观察记录保留上下文", body: "压力性损伤可能在皮肤仍完整时出现。记录部位、皮肤完整性、与周围皮肤相比的颜色和触感、本人描述，以及该处接触的物体，有利于后续专业评估。" },
      { title: "风险、观察与确认", body: "风险评估提示发生的可能性，皮肤颜色改变是一条观察线索。两者都不能直接算作已经确认的压力性损伤。损伤归类与分期需遵循机构评估流程。" },
      { title: "病区交接示例", body: "“交班前观察到左耳后与眼镜镜腿接触处有局部颜色变化，皮肤完整。患者说昨晚就觉得硌。已报告责任护士，入院时记录与后续评估结果待核对。”" },
      { title: "科研统计口径", body: "调查某日有损伤的患者比例，分母可取当日纳入评估的人数。研究住院新发情况则需明确起点、入院已存在的损伤和重复部位，区分受影响人数与损伤处数。" }
    ],
    refs: [
      { title: "Edsberg LE 等（2016）· Revised National Pressure Ulcer Advisory Panel Pressure Injury Staging System: Revised Pressure Injury Staging System · PMID 27749790", url: "https://pubmed.ncbi.nlm.nih.gov/27749790/" },
      { title: "Edsberg LE 等（2016）· 公开全文 · PMC5098472", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC5098472/" },
      { title: "DOI 10.1097/WON.0000000000000281", url: "https://doi.org/10.1097/WON.0000000000000281" },
      { title: "美国压力性损伤咨询委员会 · Pressure Injury Stages（PDF）", url: "https://npiap.com/resource/resmgr/online_store/npiap_pressure_injury_stages.pdf#page=1" }
    ]
  },
  {
    id: "cc06", type: "concept", name: "跌倒", abbr: "Falls", group: "护理安全",
    intro: "非故意地落到地面、地板或其他更低平面上的事件，记录时还需单独描述伤害情况。",
    sections: [
      { title: "按事件经过描述", body: "先说明原先的位置和动作、随后发生了什么、最后停在哪里，再区分目击资料与当事人回忆。缺乏目击者时，发现时的姿势不能说明全部经过。" },
      { title: "跌倒与险些跌倒", body: "失去平衡后抓住扶手、仍站在原处，与已经落到地面的经历有区别。被他人扶住后缓慢落到较低平面的情形须按本机构的事件定义归类。" },
      { title: "交接示例", body: "“患者自述在椅旁转身时未站稳，最后坐在地面。护士到场时见其坐在椅旁，未目击此前动作。已按病区流程报告，相关评估记录另见事件单。”" },
      { title: "指标怎么选", body: "比较病区发生频率，可按同一统计期内的跌倒事件次数除以住院患者总日数，再换算为每千住院日事件数。同一人多次跌倒时，事件数与人数需分列。" }
    ],
    refs: [
      { title: "Lamb SE 等（2005）· Development of a common outcome data set for fall injury prevention trials: the Prevention of Falls Network Europe consensus · PMID 16137297", url: "https://pubmed.ncbi.nlm.nih.gov/16137297/" },
      { title: "DOI 10.1111/j.1532-5415.2005.53455.x", url: "https://doi.org/10.1111/j.1532-5415.2005.53455.x" },
      { title: "世界卫生组织 · Falls", url: "https://www.who.int/news-room/fact-sheets/detail/falls" }
    ]
  },
  {
    id: "cc07", type: "concept", name: "健康素养", abbr: "Health literacy", group: "健康教育",
    intro: "个人获取、理解和使用健康信息与服务的能力，也与机构让这些信息和服务容易使用的程度有关。",
    sections: [
      { title: "从信息走到行动", body: "面对一张出院单，患者首先得找到联系方式，再理解不同电话的用途，最后才能选对联系渠道。三个环节遇到的困难可能各不相同。" },
      { title: "学历与实际使用能力", body: "受教育程度相近的人也可能因语言、字体大小、数字工具或对就医流程的熟悉程度而有不同表现。信息设计本身也值得检查。" },
      { title: "病区示例", body: "患者能准确读出单上的两个号码，却拿不准哪个能改约。护士发现栏目只写了科室简称，改用“更改预约”和“材料领取”说明后，请患者再选一次。" },
      { title: "改进项目记录", body: "可比较不同版式下独立找到正确电话的比例、用时和提示次数。保持测试任务和观察条件一致，记录语言辅助需求，避免据一次场景表现评价个人的全部能力。" }
    ],
    refs: [
      { title: "Santana S 等（2021）· Updating Health Literacy for Healthy People 2030: Defining Its Importance for a New Decade in Public Health · PMID 33729194", url: "https://pubmed.ncbi.nlm.nih.gov/33729194/" },
      { title: "Santana S 等（2021）· 公开全文 · PMC8435055", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8435055/" },
      { title: "DOI 10.1097/PHH.0000000000001324", url: "https://doi.org/10.1097/PHH.0000000000001324" },
      { title: "美国疾病控制与预防中心 · What Is Health Literacy?", url: "https://www.cdc.gov/health-literacy/php/about/" }
    ]
  },
  {
    id: "cc08", type: "concept", name: "复述确认", abbr: "Teach-back", group: "健康教育",
    intro: "复述确认也称回授法。邀请患者用自己的话说明所理解的内容，让讲解者发现哪里还需要换一种说法。",
    sections: [
      { title: "一个完整的沟通过程", body: "讲清一个要点后，邀请对方讲讲自己准备怎么做。若关键信息有遗漏，换用更清楚的说法或图示，再听一次对方的理解，确认疑问是否解决。" },
      { title: "复述与背诵的区别", body: "照着材料念一遍，仍可能不知道遇到具体情况怎样使用。用“我想看看刚才有没有讲清楚”开场，让对方知道可以坦然说出还没听明白的地方。" },
      { title: "床旁示例", body: "护士问“假如明天要改预约，您会从这张卡上找哪个号码？”患者选了查询结果的电话。护士解释两个栏目的用途，再请他指出改约入口并说明理由。" },
      { title: "追踪沟通质量", body: "记录讲解主题、首次复述遗漏点、重新说明方式和再次确认的结果。家属代答需另记，未尝试、暂时不便回答和尝试后仍有疑问应分别统计。" }
    ],
    refs: [
      { title: "Shersher V 等（2021）· Definitions and use of the teach-back method in healthcare consultations with patients: A systematic review and thematic synthesis · PMID 32798080", url: "https://pubmed.ncbi.nlm.nih.gov/32798080/" },
      { title: "DOI 10.1016/j.pec.2020.07.026", url: "https://doi.org/10.1016/j.pec.2020.07.026" },
      { title: "美国医疗保健研究与质量局 · Teach-Back", url: "https://www.ahrq.gov/teamstepps-program/curriculum/communication/tools/teachback.html" }
    ]
  },
  {
    id: "cc09", type: "concept", name: "职业倦怠", abbr: "Burnout", group: "护士身心健康",
    intro: "与长期工作压力未能有效缓解相关的职业现象，涉及精力耗竭、与工作疏离及职业效能感下降。",
    sections: [
      { title: "从工作情境理解", body: "可以分别了解下班后的恢复体验、对工作对象与任务的态度、完成工作时的成就感。把这些变化放回排班、任务分配、团队支持等背景中理解。" },
      { title: "与短期疲劳分开", body: "一次繁忙夜班后的疲惫只能说明当时状态。倦怠概念有明确的职业范围，不能用来概括所有生活困难，也不宜凭问卷或同事印象给个人下诊断。" },
      { title: "团队讨论示例", body: "一名护士说“最近每次沟通都像在赶时间，越来越觉得自己的工作没有用”。经本人同意，讨论只保留“沟通被频繁打断”这个工作情境，不披露发言者。" },
      { title: "匿名调查注意点", body: "预先说明调查用途，采用适用且获准使用的工具，按规定维度分析。汇报时合并可能识别个人的小组，避免以单次得分考核员工，或从横断面关联推断因果。" }
    ],
    refs: [
      { title: "Maslach C 等（2001）· Job burnout · PMID 11148311", url: "https://pubmed.ncbi.nlm.nih.gov/11148311/" },
      { title: "DOI 10.1146/annurev.psych.52.1.397", url: "https://doi.org/10.1146/annurev.psych.52.1.397" },
      { title: "世界卫生组织 · Burn-out an occupational phenomenon", url: "https://www.who.int/standards/classifications/frequently-asked-questions/burn-out-an-occupational-phenomenon" }
    ]
  },
  {
    id: "cc10", type: "concept", name: "护理交接", abbr: "Handoff", group: "护理安全",
    intro: "当照护责任转移时，交接双方传递并确认关键变化、待办事项和后续责任。",
    sections: [
      { title: "信息如何交到下一班", body: "交出方说明发生了什么、哪些工作已完成、还有什么待跟进。接收方有机会追问、复述重点并确认由谁接手，双方才能发现对同一任务的不同理解。" },
      { title: "区分写入和接收", body: "一项任务出现在交班表上，说明已有书面记录。接班者能说出最晚何时处理、需要核实什么、由谁反馈，才有了确认理解的依据。" },
      { title: "对话示例", body: "交班者说“转区后家属还没收到新的探视安排，已征得患者同意联系指定家属”。接班者回应“我在本班核实新病区的安排后回电，结果记在联系记录里”。" },
      { title: "如何观察交接质量", body: "抽查时可把待办事项作为单位，分别统计有负责人、有完成时点、接收方确认及后续完成的比例。区分没有待办与遗漏待办，研究中还应记录观察时的中断。" }
    ],
    refs: [
      { title: "Starmer AJ 等（2014）· Changes in medical errors after implementation of a handoff program · PMID 25372088", url: "https://pubmed.ncbi.nlm.nih.gov/25372088/" },
      { title: "DOI 10.1056/NEJMsa1405556", url: "https://doi.org/10.1056/NEJMsa1405556" },
      { title: "AHRQ 患者安全网 · Handoffs", url: "https://psnet.ahrq.gov/primer/handoffs" }
    ]
  },
  {
    id: "cc11", type: "concept", name: "生活质量", abbr: "Quality of life", group: "护理结局",
    intro: "个人在其文化和价值背景下，结合目标、期待及关切，对自身生活状况的感受和评价。",
    sections: [
      { title: "先听本人重视什么", body: "谈话可以从“如果下周的日子能顺心一点，您希望哪件事有所不同”开始。身体体验、情绪、人际联系与居住环境，都可能影响一个人怎样评价自己的生活。" },
      { title: "与功能和满意度区分", body: "能否独立完成日常活动反映功能表现，对服务是否满意反映就医体验。两位日常功能接近的人，可能因社会关系或生活目标不同而对生活质量评价各异。" },
      { title: "随访示例", body: "患者说“自己出门已经没问题了，可是原来的合唱活动安排在我复诊那天，我最惦记的就是见到老朋友”。可同时保留独立外出和社交受限两条信息。" },
      { title: "研究如何随访", body: "选择与研究对象、语言和研究问题相配的量表，核实授权及计分规则。各次随访保持回顾时段一致，标明本人作答或他人代答，并保留各维度及缺失情况。" }
    ],
    refs: [
      { title: "世界卫生组织立场文件（1995）· The World Health Organization Quality of Life assessment (WHOQOL): position paper from the World Health Organization · PMID 8560308", url: "https://pubmed.ncbi.nlm.nih.gov/8560308/" },
      { title: "DOI 10.1016/0277-9536(95)00112-k", url: "https://doi.org/10.1016/0277-9536(95)00112-k" },
      { title: "世界卫生组织 · WHOQOL — Measuring Quality of Life", url: "https://www.who.int/tools/whoqol" }
    ]
  },
  {
    id: "cc12", type: "concept", name: "未遂事件", abbr: "Near miss", group: "护理安全",
    intro: "具有造成伤害的可能但被及时拦截或因偶然因素避免伤害的安全事件，分类前应明确采用哪套定义。",
    sections: [
      { title: "先说明判定口径", body: "世界卫生组织患者安全分类框架把未到达患者的事件称为未遂事件。部分资料使用较宽的定义，也涵盖因偶然因素未造成伤害的情形，跨单位比较时要注明口径。" },
      { title: "与无伤害事件区分", body: "按上述世界卫生组织口径，事件已经到达患者、但未造成可辨识伤害时，单列为无伤害事件。记录“是否到达患者”和“有无伤害”能保留重新分类所需信息。" },
      { title: "病区复盘示例", body: "两份转区资料在同一打印机连续输出。分装时发现其中一页属于另一位患者，在交付前核对并拦截。复盘记录打印队列、分装环节和发现方式，不写真实姓名。" },
      { title: "改进研究怎么做", body: "可按发现环节、拦截方式及重复情境汇总，并注明来源是主动报告还是现场观察。报告数上升也可能反映报告意愿变化，不能只据报告量推断风险恶化。" }
    ],
    refs: [
      { title: "Runciman W 等（2009）· Towards an International Classification for Patient Safety: key concepts and terms · PMID 19147597", url: "https://pubmed.ncbi.nlm.nih.gov/19147597/" },
      { title: "Runciman W 等（2009）· 公开全文 · PMC2638755", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2638755/" },
      { title: "DOI 10.1093/intqhc/mzn057", url: "https://doi.org/10.1093/intqhc/mzn057" },
      { title: "AHRQ 患者安全网 · Adverse Events, Near Misses, and Errors", url: "https://psnet.ahrq.gov/primer/adverse-events-near-misses-and-errors" }
    ]
  },
  {
    id: "ct01", type: "theory", name: "自护缺陷护理理论", abbr: "Dorothea Orem", group: "护理理论",
    intro: "奥瑞姆从个人需要完成的自护活动与现有自护能力之间的差距出发，思考护理人员应提供哪些帮助。",
    sections: [
      { title: "三个相连的问题", body: "自护理论关注日常生活、发展阶段和健康变化带来的自护需求。自护缺陷理论解释何时需要帮助。护理系统理论进一步说明由谁行动、怎样分工。" },
      { title: "辨别三类护理系统", body: "完全补偿由护士代为完成相关活动，部分补偿由双方分担，支持教育侧重帮助本人学会并作出选择。同一患者在不同任务上需要的帮助程度可能不同。" },
      { title: "病区应用示例", body: "患者能自行完成晨间整理，却因惯用手活动受限而无法打开随身收纳袋。护理人员协助打开袋子，由患者取用物品。双方商量改用易开启的收纳方式，再观察使用情况。" },
      { title: "把概念变成变量", body: "以具体任务为单位记录需要做什么、本人已能完成哪些步骤、由谁协助以及原因。复评时注明工具和环境有无变化，区分能力改善和借助工具后独立程度提高。" }
    ],
    refs: [
      { title: "Orem DE、Taylor SG（1986）· Orem's general theory of nursing · PMID 3636771", url: "https://pubmed.ncbi.nlm.nih.gov/3636771/" },
      { title: "Orem DE 等（2001）· Nursing: Concepts of Practice · 第 6 版，Mosby（WorldCat 馆藏书目）", url: "https://search.worldcat.org/title/Nursing-%3A-concepts-of-practice/oclc/981434432" },
      { title: "Nursology · Orem’s Self-Care Framework", url: "https://nursology.net/nurse-theories/orems-self-care/" }
    ]
  },
  {
    id: "ct02", type: "theory", name: "适应模式", abbr: "Callista Roy", group: "护理理论",
    intro: "罗伊把人视为与环境持续互动的适应系统，先观察反应，再寻找与反应相关的内外因素。",
    sections: [
      { title: "从四个方面看变化", body: "个体层面的四种适应模式是生理功能、自我概念、角色功能和相互依赖。可分别询问日常身体体验、如何看待自己、承担哪些责任、怎样给予或获得支持。" },
      { title: "区分刺激与反应", body: "焦点刺激是眼前最直接面对的变化，相关刺激是影响这次变化的其他条件，残余刺激的影响尚未确定。患者表现出来的行为属于反应，应与推测的原因分开。" },
      { title: "病区应用示例", body: "住院让一位患者暂停接送孩子，他反复询问回家时间。交谈发现他担心失去家庭分工，家属的轮班又不固定。交接中写下本人最在意的角色变化和已确认的替代安排。" },
      { title: "研究记录", body: "针对上述情境，可记录角色受限体验、替代安排落实情况和可获得的支持，再在相同时间点复访。四种模式是观察角度，不能直接给每项打分后拼成适应得分。" }
    ],
    refs: [
      { title: "Roy C（1970）· Adaptation: a conceptual framework for nursing · PMID 5197607", url: "https://pubmed.ncbi.nlm.nih.gov/5197607/" },
      { title: "Roy SC、Corliss CP（1993）· The Roy Adaptation Model: theoretical update and knowledge for practice · PMID 8371956", url: "https://pubmed.ncbi.nlm.nih.gov/8371956/" },
      { title: "Nursology · Roy’s Adaptation Model", url: "https://nursology.net/nurse-theories/roys-adaptation-model/" }
    ]
  },
  {
    id: "ct03", type: "theory", name: "人性关怀理论", abbr: "Jean Watson", group: "护理理论",
    intro: "华生关注护患相遇时的真实在场、信任关系与人的尊严，重视患者如何体验和理解所经历的事情。",
    sections: [
      { title: "关怀发生在哪里", body: "在一次普通谈话中，护士能否暂时放下预设、倾听对方的经历、接纳复杂情绪，并让环境适合表达个人意愿，都是观察关怀过程的切入点。" },
      { title: "礼貌和关怀体验", body: "统一问候可以作为服务流程，但患者是否感到被听见，还与个人选择是否被尊重有关。有人希望家属在场，也有人希望独处一会儿再谈。" },
      { title: "床旁应用示例", body: "患者在多人病室说“这里不方便讲”。护士先停下追问，询问他愿意何时、在什么场合继续。交接只说明已商定的沟通时间与隐私偏好，避免转述旁人无需了解的细节。" },
      { title: "科研与伦理", body: "可分别观察护士是否询问沟通偏好，访谈患者是否感到被尊重、能表达不同意见。事先征得访谈同意，报告时隐去可识别情节，不能以谈话分钟数推定关怀质量。" }
    ],
    refs: [
      { title: "Watson J（1997）· The theory of Human Caring: retrospective and prospective · PMID 9277178", url: "https://pubmed.ncbi.nlm.nih.gov/9277178/" },
      { title: "DOI 10.1177/089431849701000114", url: "https://doi.org/10.1177/089431849701000114" },
      { title: "Watson J（1988）· Nursing: human science and human care. A theory of nursing · PMID 3375032", url: "https://pubmed.ncbi.nlm.nih.gov/3375032/" },
      { title: "Nursology · Watson’s Theory and Philosophy of Human Caring", url: "https://nursology.net/nurse-theories/watsons-theory-of-human-caring/" }
    ]
  },
  {
    id: "ct04", type: "theory", name: "人际关系理论", abbr: "Hildegard Peplau", group: "护理理论",
    intro: "佩普劳把有专业目标的护患关系视为护理过程的一部分，关注双方如何认识困难、利用资源和结束合作。",
    sections: [
      { title: "按阶段梳理关系", body: "定向期共同明确求助原因和彼此角色。工作期包含认同与利用，患者逐步识别可用的帮助并实际运用。结束期回看已经解决的问题，明确后续资源与关系边界。" },
      { title: "角色可以随情境变化", body: "护士可以作为信息提供者说明服务，也可以作为教育者协助练习，或通过倾听帮助澄清困惑。建立信任后仍需尊重专业边界和患者自主选择。" },
      { title: "入院到转区示例", body: "新入院的患者担心打扰护士，不知道有问题找谁。双方先明确可用的联络方式，再由患者试着说明一个需求。转区前确认他知道下一位联系人及尚未解决的问题。" },
      { title: "研究怎样落地", body: "可记录患者能否说出可用资源、是否有机会主动提问、转区时是否明确下一位联系人。提问少也可能源于担心打扰，结合访谈解释，避免仅以次数判断关系质量。" }
    ],
    refs: [
      { title: "Peplau HE（1997）· Peplau's theory of interpersonal relations · PMID 9416116", url: "https://pubmed.ncbi.nlm.nih.gov/9416116/" },
      { title: "DOI 10.1177/089431849701000407", url: "https://doi.org/10.1177/089431849701000407" },
      { title: "Nursology · Peplau’s Theory of Interpersonal Relations", url: "https://nursology.net/nurse-theories/peplaus-theory-of-interpersonal-relations/" }
    ]
  },
  {
    id: "ct05", type: "theory", name: "健康促进模式", abbr: "Nola Pender", group: "护理理论",
    intro: "彭德从既往经验、对行为的看法和现实环境理解一个人如何作出并持续健康相关的行动。",
    sections: [
      { title: "从过去经验走向计划", body: "先了解过去有没有做过、当时感受如何。再了解本人看重的益处、担心的障碍、行动信心和来自他人的影响，最后讨论哪种计划可以在日常生活中实行。" },
      { title: "意愿、信心与现实障碍", body: "“值得做”表达感知益处，“有把握做到”体现自我效能。两者都具备时，临时工作、家庭责任或其他偏好仍可能改变原定行动。" },
      { title: "随访示例", body: "患者想持续参加社区健康课堂，表示理解课程内容没有困难，却经常要临时照顾孙辈。双方了解到课程可回看，患者选择以回看作为临时无法到场时的备选方式。" },
      { title: "研究变量示例", body: "研究持续参与时，可分别记录既往参与、对课程的预期、信心、家庭支持、时间冲突和实际参与情况。若线下与回看都算参与，应预先约定完成条件及去重方法。" }
    ],
    refs: [
      { title: "Pender N · The Health Promotion Model Manual（密歇根大学原作者手册 PDF）", url: "https://deepblue.lib.umich.edu/bitstream/handle/2027.42/85350/HEALTH_PROMOTION_MANUAL_Rev_5-2011.pdf#page=1" },
      { title: "Pender NJ 等（1988）· Development and testing of the Health Promotion Model · PMID 3203354", url: "https://pubmed.ncbi.nlm.nih.gov/3203354/" },
      { title: "Nursology · Health Promotion in Nursing Practice", url: "https://nursology.net/nurse-theories/health-promotion-in-nursing-practice/" }
    ]
  },
  {
    id: "ct06", type: "theory", name: "目标达成理论", abbr: "Imogene King", group: "护理理论",
    intro: "金强调护士和患者核对彼此的理解，共同选择目标和实现方式，再判断目标是否达成。",
    sections: [
      { title: "从感知差异开始", body: "护士和患者可能对同一情境有不同理解。先让双方分别说明最关切的问题，确认理解后共同探索可用的方法，并商定各自的行动、时间和可观察的结果。" },
      { title: "区分交谈和共同约定", body: "双方交换信息后，还要就目标和方法达成一致，并据此行动。金将这一共同达成约定的过程称为 transaction。护士单方面列出的任务不能代表双方已有共识。" },
      { title: "病区应用示例", body: "护士原想讲完整本出院手册，患者最担心的是独自办复诊。双方约定离院前由患者用自己的手机查到复诊入口并说出地点，护士提供示范机会，再一起核对结果。" },
      { title: "如何记录结果", body: "每项目标保留双方确认的表述、责任分工、复核时间以及达成、部分达成、未达成或目标调整的理由。计划修订时保留原约定，避免将目标变更直接算作失败。" }
    ],
    refs: [
      { title: "King IM（1992）· King's theory of goal attainment · PMID 1538850", url: "https://pubmed.ncbi.nlm.nih.gov/1538850/" },
      { title: "DOI 10.1177/089431849200500107", url: "https://doi.org/10.1177/089431849200500107" },
      { title: "Nursology · King’s Conceptual System", url: "https://nursology.net/nurse-theories/kings-conceptual-system/" }
    ]
  },
  {
    id: "ct11", type: "theory", name: "米歇尔疾病不确定感理论", abbr: "Mishel · UIT", group: "适应与应对",
    intro: "当病情线索难以理解或结果难以预料时，患者怎样解释这种不确定，随后如何应对？",
    sections: [
      { title: "核心构念", body: "疾病不确定感理论（Uncertainty in Illness Theory）把线索的清晰程度、对事件的熟悉程度、可利用的解释与支持联系起来。患者可能把不确定看成威胁，也可能认为仍有转机。评价不同，应对方式也可能不同。" },
      { title: "急性事件与长期不确定", body: "1988 年的理论可用于理解等待结果时的体验。1990 年的修订进一步关注慢性病或可能复发时长期存在的不确定。研究长期适应时，也要询问患者如何在结果未明时安排生活。" },
      { title: "访谈示例", body: "两位患者都在等复查。一位不知道何时能收到结果，另一位知道日期，却不确定这次检查对复工意味着什么。访谈可追问缺少哪条线索、本人怎样理解、随后调整了什么计划。" },
      { title: "研究变量示例", body: "在预约时记录患者能否说清报告获取流程，等待期间评估不确定感，复诊后询问原计划是否受影响。另记实际等待天数和报告结果，避免把结果本身带来的变化都归于沟通。" }
    ],
    framework: ["报告获取流程的清晰程度", "等待期间的疾病不确定感", "复诊后报告的生活计划受影响程度", "肿瘤复查等待期的生活安排"],
    contrast: "ct02", related: ["cc19", "cc27", "cc16"],
    refs: [
      { title: "Mishel MH（1988）· Uncertainty in illness · PMID 3203947", url: "https://pubmed.ncbi.nlm.nih.gov/3203947/" },
      { title: "Mishel MH（1990）· Reconceptualization of the uncertainty in illness theory · PMID 2292449", url: "https://pubmed.ncbi.nlm.nih.gov/2292449/" },
      { title: "理论修订原文 · DOI 10.1111/j.1547-5069.1990.tb00225.x", url: "https://doi.org/10.1111/j.1547-5069.1990.tb00225.x" }
    ]
  },
  {
    id: "ct12", type: "theory", name: "科尔卡巴舒适理论", abbr: "Katharine Kolcaba", group: "关怀照护",
    intro: "从患者最希望改善的体验出发，区分当下需要得到满足、内心安适，以及即使仍有困难也能继续做重要的事。",
    sections: [
      { title: "舒适的三种体验", body: "舒适理论（Theory of Comfort）描述缓解、安适和超越三种体验。研究者可以分别追问哪种需要得到满足、什么时候感到安心，以及仍有不适时能否继续参与自己重视的活动。三种体验可同时出现。" },
      { title: "四种情境", body: "从身体、心理精神、社会文化和环境四个方面寻找舒适需要。例如同样说“晚上不踏实”，可能与身体不适、担心隐私、想念家人或灯光有关。仅记录疼痛强度容易遗漏其他方面。" },
      { title: "病区应用示例", body: "同室患者交流到深夜，受访者表示既想早点休息又不愿破坏关系。访谈可分别记录声音、能否表达休息需要、他人怎样回应及次晨本人的感受。" },
      { title: "研究变量示例", body: "于睡前记录期望改善的主要情境，次晨复核该需要是否得到满足及本人对休息的评价。分别分析环境记录与主观评价，不能仅凭病房安静就推断患者感到舒适。" }
    ],
    framework: ["夜间环境干扰", "患者感知的环境舒适度", "次晨自评的休息恢复感", "普通病房夜间休息体验"],
    contrast: "ct03", related: ["cc32", "cc21", "cs03"],
    refs: [
      { title: "Kolcaba KY（1994）· A theory of holistic comfort for nursing · PMID 7930099", url: "https://pubmed.ncbi.nlm.nih.gov/7930099/" },
      { title: "舒适理论原文 · DOI 10.1111/j.1365-2648.1994.tb01202.x", url: "https://doi.org/10.1111/j.1365-2648.1994.tb01202.x" },
      { title: "三种体验和四种情境的应用示例 · PMC7705827", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7705827/" }
    ]
  },
  {
    id: "ct13", type: "theory", name: "伦茨不愉快症状理论", abbr: "Lenz · TOUS", group: "症状管理",
    intro: "当多种症状同时出现，哪些因素影响患者的体验，这些体验又如何妨碍日常活动？",
    sections: [
      { title: "因素、体验和功能", body: "不愉快症状理论（Theory of Unpleasant Symptoms，亦译不舒适症状理论）关注生理、心理和情境因素。描述每种症状时，可分别记录强度、时间特征、困扰程度和具体感受，再考察日常功能。" },
      { title: "区分强度和困扰", body: "同样强度的疲乏，若发生在必须出门的早晨，可能比睡前更令人困扰。研究者还需询问其他同时发生的症状，注意活动受限也可能反过来改变症状体验。" },
      { title: "日记示例", body: "参与者记录前一晚夜醒情况，次晨描述疲乏强度及困扰，傍晚回顾哪些计划内活动完成了，哪些没有安排。这样可区分因症状放弃活动和当天本来就没有计划。" },
      { title: "研究变量示例", body: "连续记录一周，以每人每天为一个观察单位。比较同一参与者不同日期的疲乏和活动完成情况，分析时处理重复测量的相关性。只有同日关联时，保留双向解释。" }
    ],
    framework: ["前一晚的夜醒情况", "晨起疲乏及困扰程度", "当日计划内活动完成比例", "慢病患者疲乏与日常活动"],
    contrast: "ct14", related: ["cc31", "cc21", "cc32"],
    refs: [
      { title: "Lenz ER 等（1997）· The middle-range theory of unpleasant symptoms: an update · PMID 9055027", url: "https://pubmed.ncbi.nlm.nih.gov/9055027/" },
      { title: "理论修订原文 · DOI 10.1097/00012272-199703000-00003", url: "https://doi.org/10.1097/00012272-199703000-00003" },
      { title: "癌症患者睡眠研究中的理论比较 · PMC2908997", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2908997/" }
    ]
  },
  {
    id: "ct14", type: "theory", name: "症状管理模式", abbr: "UCSF · Dodd · SMM", group: "症状管理",
    intro: "把患者经历了什么、采取了哪些管理策略、后来哪些方面发生变化放在同一个时间轴上。",
    sections: [
      { title: "模式的三个维度", body: "加州大学旧金山分校团队的症状管理模型（Symptom Management Model）包括症状体验、症状管理策略和结局。Dodd 等在 2001 年介绍修订版。三个维度相互影响，个体、健康与疾病状态及环境构成具体情境。" },
      { title: "区分建议和实际执行", body: "护理记录里提出了建议，只能说明信息已传递。研究管理策略还需了解患者是否采用、由谁协助、何时使用，以及为何调整。症状没有变化时，先核对实际经历的过程。" },
      { title: "延续护理随访示例", body: "在居家疲乏研究中，受访者描述原打算把家务分次完成，但家人白天不在家，实际改为周末集中处理。记录原计划、实际安排和改变原因，再询问活动后疲乏及家务完成情况。" },
      { title: "研究变量示例", body: "按日记录晨起疲乏、当天采用的策略和晚间受限活动。比较不同策略时考虑起始症状和可获得的帮助。症状更重的人可能更常采用策略，简单组间差异不足以判定策略效果。" }
    ],
    framework: ["晨起疲乏程度", "患者实际采用的活动安排", "晚间报告的受限活动数", "出院后居家疲乏管理"],
    contrast: "ct13", related: ["cc21", "cc31", "ct08"],
    refs: [
      { title: "Dodd M 等（2001）· Advancing the science of symptom management · PMID 11298204", url: "https://pubmed.ncbi.nlm.nih.gov/11298204/" },
      { title: "症状管理模式修订原文 · DOI 10.1046/j.1365-2648.2001.01697.x", url: "https://doi.org/10.1046/j.1365-2648.2001.01697.x" }
    ]
  },
  {
    id: "ct15", type: "theory", name: "斯旺森关怀理论", abbr: "Kristen Swanson", group: "关怀照护",
    intro: "从当事人视角识别护理中的关怀过程，尤其适合研究患者或家属在困难经历中如何感受到理解和支持。",
    sections: [
      { title: "五种关怀过程", body: "Swanson 的关怀中域理论（Theory of Caring）源于围产期相关研究。可从了解当事人的经历、陪伴、代为完成暂时难以完成的事、帮助本人获得能力、保持对其能力的信念五方面分析。它们可以交织出现。" },
      { title: "区分代为完成与支持自主", body: "护理人员代为联系资源，解决了当下的困难。陪同家属找到查询办法，让家属日后能够自行联系，则体现能力支持。同一段互动可以包括两种过程，编码时记录当事人的解释。" },
      { title: "家属访谈示例", body: "在新生儿病区家属访谈中，可请家属回忆最近一次特别想了解孩子近况的时刻，讲述对方做了什么、哪里有帮助，以及哪一件事仍希望自己参与。" },
      { title: "研究变量示例", body: "分析访谈时先标记具体互动，再对照五种关怀过程，保留难以归类的片段。将家属希望的参与方式与实际体验配对，关注双方感受不一致的情况。编码次数不能直接代表关怀质量。" }
    ],
    framework: ["家属希望参与的事项", "家属描述的关怀过程", "家属感知的参与需要满足情况", "新生儿病区的家属参与体验"],
    contrast: "ct03", related: ["ct04", "cc04", "cc20"],
    refs: [
      { title: "Swanson KM（1991）· Empirical development of a middle range theory of caring · PMID 2030995", url: "https://pubmed.ncbi.nlm.nih.gov/2030995/" },
      { title: "Swanson KM（1993）· Nursing as informed caring for the well-being of others · PMID 8288305", url: "https://pubmed.ncbi.nlm.nih.gov/8288305/" },
      { title: "理论阐释原文 · DOI 10.1111/j.1547-5069.1993.tb00271.x", url: "https://doi.org/10.1111/j.1547-5069.1993.tb00271.x" },
      { title: "五种关怀过程在敏感议题访谈研究中的应用 · PMC2818299", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2818299/" }
    ]
  },
  {
    id: "ct16", type: "theory", name: "慢性病轨迹框架", abbr: "Corbin · Strauss", group: "出院延续",
    intro: "沿着病程的变化，追踪患者、家属和专业人员如何重新安排照护任务、日常生活与个人角色。",
    sections: [
      { title: "疾病轨迹与照护工作", body: "科宾和施特劳斯的慢性病轨迹模式（Chronic Illness Trajectory Model）同时关注病情演变和应对病情所做的工作。例如安排复诊、调整家庭分工，以及重新理解自己作为父母或在职者的角色。" },
      { title: "区分阶段和日期", body: "出院后第一个月是按日历界定的窗口。即使两人出院时间相同，一人已恢复日常安排，另一人还在反复调整计划。可依据参与者描述的关键变化标记阶段，允许反复和回退。" },
      { title: "时间线访谈示例", body: "请受访者选出回家后最难安排生活的一周，在时间线上标出何时需要额外帮助、谁承担了原来的任务、哪些工作一直没有恢复。患者与家属的描述分别保留。" },
      { title: "研究变量示例", body: "以照护任务重新分配的日期为节点，比较前后两周任务承担者和角色恢复情况。同步登记病情变化及再入院，标出无法回忆的时间段。任务转给家属后，患者负担和家庭负担可能变化不同。" }
    ],
    framework: ["病程中的关键变化", "家庭照护任务重新分配", "患者自述的日常角色恢复情况", "慢病患者出院后家庭分工的变化"],
    contrast: "ct07", related: ["cc03", "cc20", "cc25"],
    refs: [
      { title: "Corbin JM, Strauss A（1991）· A nursing model for chronic illness management based upon the Trajectory Framework · PMID 1763239", url: "https://pubmed.ncbi.nlm.nih.gov/1763239/" },
      { title: "Corbin JM（1998）· The Corbin and Strauss Chronic Illness Trajectory model: an update · PMID 9805470", url: "https://pubmed.ncbi.nlm.nih.gov/9805470/" },
      { title: "癌症康复过渡期对疾病轨迹理论的应用 · PMC3664233", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3664233/" }
    ]
  },
  {
    id: "cc25", type: "concept", name: "出院准备度", abbr: "Readiness for hospital discharge · RHDS", group: "护理结局",
    intro: "临近离院时，患者自觉身体和心理状态如何，对居家照护知道多少，能否应付现实困难，预计能得到哪些支持。",
    sections: [
      { title: "理论性定义", body: "出院准备度反映患者对离院后生活的准备情况。Weiss 等从个人状态、照护知识、自觉应对能力和预期支持四方面考察。同一位患者可能清楚复诊安排，却对回家后无人协助感到不安。" },
      { title: "操作性定义示例", body: "对计划回家的成年住院患者，在出院指导结束后、实际离院前使用经核准的出院准备度量表（RHDS）患者版。固定测量时间，记录量表版本和当时是否有人协助作答，按对应手册处理缺项。" },
      { title: "患者、护士与照护者", body: "患者的自评、护士对患者准备程度的判断、家属对自己能否承担照护的判断来自不同视角。若研究护患评分差异，需要对同一患者配对并核对两个版本量尺是否可比。" },
      { title: "随访研究示例", body: "出院后第七天询问患者哪项计划没有完成、遇到什么困难。分别报告预期支持和实际获得的帮助。准备度问卷用于研究患者体验，不能单凭分数决定出院安排。" }
    ],
    related: ["ct07", "cc20", "cf05", "cc08"],
    refs: [
      { title: "Weiss ME, Piacentine LB（2006）· Psychometric properties of the Readiness for Hospital Discharge Scale · PMID 17278337", url: "https://pubmed.ncbi.nlm.nih.gov/17278337/" },
      { title: "量表验证原文 · DOI 10.1891/jnm-v14i3a002", url: "https://doi.org/10.1891/jnm-v14i3a002" },
      { title: "马凯特大学护理学院 · RHDS 版本、翻译与许可信息", url: "https://www.marquette.edu/nursing/readiness-hospital-discharge-scale.php" }
    ]
  },
  {
    id: "cc26", type: "concept", name: "衰弱", abbr: "Frailty · Fried phenotype", group: "护理安全",
    intro: "老年人面对生活或健康变化时应对能力减弱，可能出现体重、体力和活动水平等方面的改变。",
    sections: [
      { title: "理论性定义", body: "Fried 等从身体衰弱表型考察非意愿性体重下降、疲惫、肌力减弱、步速减慢和身体活动减少。研究者需说明选用身体表型还是按多项健康缺陷累积构建的衰弱指数（Frailty Index）。" },
      { title: "操作性定义示例", body: "社区随访研究可选定已在目标人群中验证的 Fried 表型方案，按同一方案完成五个维度的评估。原研究以满足三项及以上界定衰弱。换用其他版本时，说明各项测量和界值的依据。" },
      { title: "与失能和共病区分", body: "日常生活活动受限体现失能，同时患多种疾病体现共病。两者都可能与衰弱同时出现。只有 Barthel 指数或慢性病数量时，无法据此计算完整的身体衰弱表型。" },
      { title: "研究记录示例", body: "若研究基线衰弱与后续跌倒的关联，可同时记录既往跌倒和活动能力。对步速或握力无法测量者保留缺失原因，报告被排除者特征，避免把无法完成测试直接记作正常。" }
    ],
    related: ["cc06", "cs04", "cf01"],
    refs: [
      { title: "Fried LP 等（2001）· Frailty in older adults: evidence for a phenotype · PMID 11253156", url: "https://pubmed.ncbi.nlm.nih.gov/11253156/" },
      { title: "身体衰弱表型原文 · DOI 10.1093/gerona/56.3.m146", url: "https://doi.org/10.1093/gerona/56.3.m146" },
      { title: "Searle SD 等（2008）· A standard procedure for creating a frailty index · PMID 18826625", url: "https://pubmed.ncbi.nlm.nih.gov/18826625/" },
      { title: "累积缺陷法构建衰弱指数全文 · PMC2573877", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2573877/" }
    ]
  },
  {
    id: "cc27", type: "concept", name: "癌症复发恐惧", abbr: "Fear of cancer recurrence · FCR", group: "肿瘤护理",
    intro: "患者担心癌症可能再次出现或继续进展。复查前后的短时担忧和长期妨碍生活的担忧，需要分别观察。",
    sections: [
      { title: "理论性定义", body: "Lebel 等的共识将复发恐惧的关注点放在癌症再次出现或进展的可能性。访谈中先请患者说出具体担心的事，再了解这种担心由什么触发、持续多久、是否限制工作与日常安排。" },
      { title: "操作性定义示例", body: "在复查前一周及获知结果后一周，使用同一经授权且适用的癌症复发恐惧量表（FCRI）版本。预先指定主要分析全量表还是严重程度分量表，前后测量保持一致，另记实际获知结果的时间。" },
      { title: "区分复发风险和主观体验", body: "一位受访者看到复诊提醒就反复担忧，另一位更担心往返医院的费用。两人的压力都值得记录，但后者更接近经济负担。担忧程度不能用于推算肿瘤复发概率。" },
      { title: "分析注意", body: "分别报告担忧强度和对生活的影响，记录检查结果、病程阶段及失访情况。若复查后评分下降，需要考虑获知结果这一事件，不能直接归因于同期开展的随访服务。" }
    ],
    related: ["ct11", "cc19", "cc18", "cs02"],
    refs: [
      { title: "Lebel S 等（2016）· From normal response to clinical problem: definition and clinical features of fear of cancer recurrence · PMID 27169703", url: "https://pubmed.ncbi.nlm.nih.gov/27169703/" },
      { title: "概念共识原文 · DOI 10.1007/s00520-016-3272-5", url: "https://doi.org/10.1007/s00520-016-3272-5" },
      { title: "Simard S, Savard J（2009）· Fear of Cancer Recurrence Inventory: development and initial validation of a multidimensional measure of fear of cancer recurrence · PMID 18414902", url: "https://pubmed.ncbi.nlm.nih.gov/18414902/" }
    ]
  },
  {
    id: "cc28", type: "concept", name: "决策冲突", abbr: "Decisional conflict · DCS", group: "健康教育",
    intro: "在几种可选方案之间犹豫时，患者可能缺少信息、尚未想清最重视的结果，或感到缺少支持。",
    sections: [
      { title: "理论性定义", body: "决策冲突关心当事人对某一项选择的不确定感及其来源。O’Connor 的决策冲突量表（DCS）还可用于了解做出选择后，当事人对决定是否知情、符合个人价值并能够实行的看法。" },
      { title: "操作性定义示例", body: "研究门诊与居家两种随访方式的选择时，在介绍方案后和完成共同决策讨论后各测量一次。根据是否已做决定选用适用版本，预先说明尚未选择者如何处理，避免将缺失项记为零分。" },
      { title: "与人际意见不合区分", body: "患者和家属意见一致，患者仍可能担心选错。双方意见不同，患者也可能十分确定自己的偏好。应分别记录本人犹豫程度、家属意见和患者感到的外部压力。" },
      { title: "访谈与分析示例", body: "患者已了解两种方案的时间成本，却还在权衡便利和面对面交流。可询问“现在最难取舍的是哪一点”。报告冲突变化及其原因，不能仅以选择某一方案的人数评价决策质量。" }
    ],
    related: ["ct06", "ct04", "cc07"],
    refs: [
      { title: "O'Connor AM（1995）· Validation of a decisional conflict scale · PMID 7898294", url: "https://pubmed.ncbi.nlm.nih.gov/7898294/" },
      { title: "量表验证原文 · DOI 10.1177/0272989X9501500105", url: "https://doi.org/10.1177/0272989X9501500105" },
      { title: "渥太华医院研究所 · Decisional Conflict Scale 版本与手册", url: "https://decisionaid.ohri.ca/eval_dcs.html" }
    ]
  },
  {
    id: "cc29", type: "concept", name: "团队心理安全感", abbr: "Team psychological safety", group: "护理安全",
    intro: "团队成员是否相信承认自己有疑问、请求帮助或提出不同意见时，能够得到尊重和认真回应。",
    sections: [
      { title: "理论性定义", body: "Edmondson 从团队学习出发，关注成员对人际冒险后果的共同预期。在护理团队中，可观察新成员提出疑问、承认遗漏或指出流程问题时，同事和带教者如何回应。" },
      { title: "操作性定义示例", body: "明确团队边界和共同工作时长，匿名收集每位护士对所在团队的评价。若计划汇总为病区得分，先检查各病区的样本覆盖、组内一致性及组间差异。证据不足时保留个人感知层面的分析。" },
      { title: "与患者安全事件数量区分", body: "主动报告未遂事件的次数增加，可能与团队更愿意发声有关，也可能与观察机会、报告制度或风险暴露有关。仅凭报告数不能判断团队氛围或患者实际风险。" },
      { title: "交接班观察示例", body: "观察同事追问待办事项时，接班者是否回应并一起核对。分别记录可提问的机会、实际提问及回应方式。报告时合并少人数小组，避免通过班次和岗位反推出个人身份。" }
    ],
    related: ["cc12", "cc10", "cf08", "cc30"],
    refs: [
      { title: "Edmondson A（1999）· Psychological Safety and Learning Behavior in Work Teams · DOI 10.2307/2666999", url: "https://doi.org/10.2307/2666999" },
      { title: "Ito A 等（2022）· A concept analysis of psychological safety: Further understanding for application to health care · PMID 34651454", url: "https://pubmed.ncbi.nlm.nih.gov/34651454/" },
      { title: "医疗情境概念分析全文 · PMC8685887", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8685887/" }
    ]
  },
  {
    id: "cc30", type: "concept", name: "道德困扰", abbr: "Moral distress · MMD-HP", group: "护士身心健康",
    intro: "护士经历与专业价值有关的事件时感到痛苦，例如认为需要倾听患者的意愿，却因现实限制难以做到。",
    sections: [
      { title: "理论性定义", body: "道德困扰也译作道德苦恼。经典界定强调知道何为合宜行动，却受到制度或环境约束。较宽的界定也讨论道德不确定和价值冲突。研究方案要写清采用哪种定义。" },
      { title: "操作性定义示例", body: "调查临床护士的道德困扰时，可查阅卫生专业人员道德困扰测量工具（MMD-HP）原始验证研究。核对适用人群、语言版本和授权要求，依据手册处理事件发生频率与困扰强度，保留两类原始信息。" },
      { title: "与职业倦怠区分", body: "工作量大带来的耗竭可与道德困扰并存。访谈需要了解当时涉及什么责任或价值、受访者希望如何做、受到哪些限制，以及痛苦与该事件的联系。仅有疲惫体验时证据不足。" },
      { title: "访谈示例与隐私", body: "以一次沟通时间受限的经历为线索，请参与者描述希望为患者争取什么、实际能做到什么及事后的感受。允许跳过问题，整理资料时移除具体日期、床号及可识别个人的岗位组合。" }
    ],
    related: ["cc09", "cc17", "cc29"],
    refs: [
      { title: "Morley G 等（2019）· What is 'moral distress'? A narrative synthesis of the literature · PMID 28990446", url: "https://pubmed.ncbi.nlm.nih.gov/28990446/" },
      { title: "道德困扰界定与争议全文 · PMC6506903", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC6506903/" },
      { title: "Epstein EG 等（2019）· Enhancing Understanding of Moral Distress: The Measure of Moral Distress for Health Care Professionals · PMID 31002584", url: "https://pubmed.ncbi.nlm.nih.gov/31002584/" },
      { title: "MMD-HP 验证原文 · DOI 10.1080/23294515.2019.1586008", url: "https://doi.org/10.1080/23294515.2019.1586008" }
    ]
  },
  {
    id: "cc31", type: "concept", name: "症状群", abbr: "Symptom cluster", group: "肿瘤护理",
    intro: "多种症状在相近时间共同出现且彼此有关时，可以研究它们是否构成相对稳定的组合。",
    sections: [
      { title: "理论性定义", body: "Kim 等的概念分析将两种及以上共同出现且彼此相关的症状作为研究起点。不同研究对最少症状数、同时出现的时间范围和关联强度有不同要求。形成组合的症状未必来自同一病因。" },
      { title: "操作性定义示例", body: "研究疲乏、睡眠不佳和疼痛时，可预先指定这三项为候选组合。使用同一回顾时段收集各自的出现与强度信息，报告三者共同出现的人数和比例，并检验各症状之间的关联。" },
      { title: "与症状负担区分", body: "症状负担描述个人承受的总体困扰和生活影响。症状群关注哪些症状经常一起出现。同样的总分可以来自完全不同的症状组合，总分相近不足以说明存在同一个症状群。" },
      { title: "分析与复核示例", body: "先说明准备将症状归组还是将患者分型。若用探索性因子分析研究症状组合，应报告纳入哪些症状、如何处理低发生率条目及保留因子的依据，再用另一时点或样本核对组合是否稳定。" }
    ],
    related: ["ct13", "ct14", "cc21", "cc32"],
    refs: [
      { title: "Kim HJ 等（2005）· Symptom clusters: concept analysis and clinical implications for cancer nursing · PMID 16046888", url: "https://pubmed.ncbi.nlm.nih.gov/16046888/" },
      { title: "症状群概念分析原文 · DOI 10.1097/00002820-200507000-00005", url: "https://doi.org/10.1097/00002820-200507000-00005" }
    ]
  },
  {
    id: "cc32", type: "concept", name: "睡眠质量", abbr: "Sleep quality", group: "护理结局",
    intro: "从本人对睡眠的整体感受出发，结合入睡等待时间、实际睡眠时长、入睡后清醒时间和睡眠效率进行描述。",
    sections: [
      { title: "理论性定义", body: "Nelson 等的概念分析强调本人对睡眠体验各方面的满意程度。两人即使睡眠总时长相同，入睡难易、夜间醒来后清醒多久和次日感受也可能不同。" },
      { title: "操作性定义示例", body: "若研究过去一个月的整体睡眠，可按经核准版本使用匹兹堡睡眠质量指数（PSQI）。若只研究昨夜病房体验，应选与单夜相匹配的工具或睡眠日记，注明填写时间和回顾范围。" },
      { title: "睡眠日记示例", body: "模拟记录中，一位参与者卧床八小时，估计入睡用时半小时，夜间合计清醒一小时，醒来后随即起床。估计睡眠六个半小时，以实际睡眠时间除以卧床时间，睡眠效率约为 81.3%。" },
      { title: "分析注意", body: "区分本人估计、设备推算和护理观察。夜间巡视记录的安静卧床时长无法直接代替实际睡眠时长。若每人连续填写多夜，报告有效夜数和缺失原因，区分个体差异与每晚变化。" }
    ],
    related: ["cs03", "ct12", "cc31"],
    refs: [
      { title: "Nelson KL 等（2022）· Sleep quality: An evolutionary concept analysis · PMID 34610163", url: "https://pubmed.ncbi.nlm.nih.gov/34610163/" },
      { title: "睡眠质量概念分析原文 · DOI 10.1111/nuf.12659", url: "https://doi.org/10.1111/nuf.12659" },
      { title: "Buysse DJ 等（1989）· The Pittsburgh Sleep Quality Index: a new instrument for psychiatric practice and research · PMID 2748771", url: "https://pubmed.ncbi.nlm.nih.gov/2748771/" }
    ]
  }
];
if(typeof module!=='undefined')module.exports=nursingCore;
