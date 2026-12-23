--レイズ・ムーンの天 シエロ－ショーダウン
local s,id,o=GetID()
function s.initial_effect(c)
	c:EnableReviveLimit()
	aux.AddXyzProcedure(c,nil,7,2,nil,nil,99)
	--attach and detach
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_ATKCHANGE+CATEGORY_DAMAGE)
	e1:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_O)
	e1:SetCode(EVENT_PHASE+PHASE_BATTLE_START)
	e1:SetRange(LOCATION_MZONE)
	e1:SetCountLimit(1)
	e1:SetTarget(s.target)
	e1:SetOperation(s.operation)
	c:RegisterEffect(e1)
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	local c=e:GetHandler()
	if chk==0 then
		return c:IsType(TYPE_XYZ)
			and Duel.GetMatchingGroupCount(Card.IsCanOverlay,tp,LOCATION_HAND,0,nil)+Duel.GetFieldGroupCount(tp,LOCATION_DECK,0)>=2
	end
end
function s.lv7filter(c)
	return c:IsType(TYPE_MONSTER) and c:IsLevel(7)
end
function s.rmfilter(c)
	return c:IsSetCard(0x1ec)
end
function s.samecheck(g)
	return g:GetClassCount(Card.GetCode)==1
end
function s.checklv7(c)
	return c:GetOverlayGroup():FilterCount(s.lv7filter,nil)>=2
end
function s.checksame(c)
	return c:GetOverlayGroup():CheckSubGroup(s.samecheck,3,3)
end
function s.checkrm(c)
	local g=c:GetOverlayGroup():Filter(s.rmfilter,nil)
	return g:CheckSubGroup(aux.dncheck,5,5)
end
function s.operation(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	if not (c:IsRelateToChain() and c:IsType(TYPE_XYZ) and not c:IsImmuneToEffect(e)) then return end
	local hct=Duel.GetMatchingGroupCount(Card.IsCanOverlay,tp,LOCATION_HAND,0,nil)
	local dct=Duel.GetFieldGroupCount(tp,LOCATION_DECK,0)
	if hct+dct<2 then return end
	local minh=math.max(0,2-dct)
	local maxh=math.min(2,hct)
	local sg=Group.CreateGroup()
	if maxh>0 and (minh>0 or Duel.SelectYesNo(tp,aux.Stringid(id,1))) then
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_XMATERIAL)
		sg=Duel.SelectMatchingCard(tp,Card.IsCanOverlay,tp,LOCATION_HAND,0,minh,maxh,nil)
	end
	local need=2-sg:GetCount()
	local fg=Group.CreateGroup()
	if need>0 then
		local dg=Duel.GetDecktopGroup(tp,need)
		if dg:GetCount()<need then return end
		fg:Merge(dg:Filter(aux.NOT(Card.IsCanOverlay),nil))
		dg:Sub(fg)
		Duel.DisableShuffleCheck()
		sg:Merge(dg)
	end
	if sg:GetCount()+fg:GetCount()~=2 then return end
	Duel.Overlay(c,sg)
	if fg:GetCount()>0 then
		Duel.SendtoGrave(fg,REASON_RULE)
	end
	if sg:GetCount()~=2 then return end
	if not c:CheckRemoveOverlayCard(tp,1,REASON_EFFECT) then return end
	local b1=s.checklv7(c) and c:IsFaceup()
	local b2=s.checksame(c)
	local b3=s.checkrm(c) and c:IsFaceup()
	if not (b1 or b2 or b3) then return end
	if not Duel.SelectYesNo(tp,aux.Stringid(id,2)) then return end
	local op=aux.SelectFromOptions(tp,
		{b1,aux.Stringid(id,3),1},
		{b2,aux.Stringid(id,4),2},
		{b3,aux.Stringid(id,5),3})
	local og=c:GetOverlayGroup()
	local rg=nil
	if op==1 then
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_REMOVEXYZ)
		rg=og:FilterSelect(tp,s.lv7filter,2,2,nil)
	elseif op==2 then
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_REMOVEXYZ)
		rg=og:SelectSubGroup(tp,s.samecheck,false,3,3)
	elseif op==3 then
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_REMOVEXYZ)
		rg=og:Filter(s.rmfilter,nil):SelectSubGroup(tp,aux.dncheck,false,5,5)
	end
	if not rg or #rg==0 then return end
	Duel.SendtoGrave(rg,REASON_EFFECT)
	Duel.RaiseSingleEvent(c,EVENT_DETACH_MATERIAL,e,0,0,0,0)
	Duel.BreakEffect()
	if op==1 then
		local e1=Effect.CreateEffect(c)
		e1:SetType(EFFECT_TYPE_SINGLE)
		e1:SetCode(EFFECT_SET_ATTACK_FINAL)
		e1:SetValue(c:GetAttack()*2)
		e1:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END+RESET_DISABLE)
		c:RegisterEffect(e1)
	elseif op==2 then
		Duel.SetLP(1-tp,Duel.GetLP(1-tp)-3000)
	elseif op==3 then
		local e1=Effect.CreateEffect(c)
		e1:SetType(EFFECT_TYPE_SINGLE)
		e1:SetCode(EFFECT_SET_ATTACK_FINAL)
		e1:SetValue(5000)
		e1:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END+RESET_DISABLE)
		c:RegisterEffect(e1)
		local e2=Effect.CreateEffect(c)
		e2:SetType(EFFECT_TYPE_SINGLE)
		e2:SetCode(EFFECT_EXTRA_ATTACK)
		e2:SetProperty(EFFECT_FLAG_CANNOT_DISABLE)
		e2:SetValue(4)
		e2:SetReset(RESET_EVENT+RESETS_STANDARD+RESET_PHASE+PHASE_END)
		c:RegisterEffect(e2)
	end
end
